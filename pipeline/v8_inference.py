"""V8 inference. Input X: (N,17,13,4), RH percent, T Kelvin, U/V m/s, north-first; times UTC YYYYMMDDHH. Output (N,70,35,4), south-first. Include context hours in X and slice requested hours afterwards."""
import math
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
def hours_of(t): return np.array([int(k[-2:]) for k in t])
def to_dt(t): return pd.to_datetime(t,format='%Y%m%d%H')
def windows(X, t, lags):
    ts = to_dt(t); pos = {k: i for i, k in enumerate(ts)}
    out = np.empty((len(X), len(lags)) + X.shape[1:], np.float32)
    for i, k in enumerate(ts):
        for j, lag in enumerate(lags):
            idx = pos.get(k - pd.Timedelta(hours=lag))
            if idx is None:   # hueco: la hora disponible más cercana hacia el presente (sirve para horas pasadas y futuras)
                stp = -1 if lag > 0 else 1
                idx = next((pos[k - pd.Timedelta(hours=l)] for l in range(lag + stp, 0, stp)
                            if (k - pd.Timedelta(hours=l)) in pos), i)
            out[i, j] = X[idx]
    return out

def add_derived(W):
    U, V = W[..., 2], W[..., 3]
    sp = np.sqrt(U ** 2 + V ** 2)
    return np.concatenate([W, sp[..., None], (U / (sp + 0.1))[..., None], (V / (sp + 0.1))[..., None]], -1)

def block(ci, co):
    g = 8 if co % 8 == 0 else 1
    return nn.Sequential(nn.Conv2d(ci, co, 3, padding=1), nn.GroupNorm(g, co), nn.GELU(),
                         nn.Conv2d(co, co, 3, padding=1), nn.GroupNorm(g, co), nn.GELU())

class DownscaleUNet(nn.Module):
    def __init__(self, static, grid, n_ch, w=64, cw=64, n_learned=8):
        super().__init__()
        self.register_buffer('static', torch.tensor(static))
        self.register_buffer('grid', torch.tensor(grid))
        self.coarse = nn.Sequential(
            nn.Conv2d(n_ch + 2, cw, 3, padding=1), nn.GELU(),
            nn.Conv2d(cw, cw, 3, padding=1), nn.GELU(),
            nn.Conv2d(cw, cw, 3, padding=2, dilation=2), nn.GELU())
        self.glob = nn.Sequential(nn.Linear(cw, cw), nn.GELU())
        self.learned = nn.Parameter(torch.zeros(1, n_learned, 70, 35))
        cin = cw + cw + n_ch + static.shape[1] + 2 + 4 + n_learned
        self.e1, self.e2, self.e3 = block(cin, w), block(w, 2 * w), block(2 * w, 4 * w)
        self.mid = block(4 * w, 4 * w)
        self.d3, self.d2, self.d1 = block(8 * w, 2 * w), block(4 * w, w), block(2 * w, w)
        self.head = nn.Conv2d(w, 4, 1)
        nn.init.zeros_(self.head.weight); nn.init.zeros_(self.head.bias)

    def forward(self, x, h, base_n):
        B = x.shape[0]
        ang = 2 * math.pi * h / 24
        hh = torch.stack([torch.sin(ang), torch.cos(ang)], 1)[..., None, None]
        c = self.coarse(torch.cat([x, hh.expand(B, 2, 17, 13)], 1))
        g = self.glob(c.mean((2, 3)))[..., None, None].expand(-1, -1, 70, 35)
        grid = self.grid.expand(B, -1, -1, -1)
        cf = F.grid_sample(c, grid, mode='bilinear', align_corners=True)
        xf = F.grid_sample(x, grid, mode='bilinear', align_corners=True)
        f = torch.cat([cf, g, xf, self.static.expand(B, -1, -1, -1), hh.expand(B, 2, 70, 35),
                       base_n, self.learned.expand(B, -1, -1, -1)], 1)
        f = F.pad(f, (0, 5, 0, 2), mode='replicate')
        e1 = self.e1(f); e2 = self.e2(F.avg_pool2d(e1, 2)); e3 = self.e3(F.avg_pool2d(e2, 2))
        m = self.mid(F.avg_pool2d(e3, 2))
        up = lambda a, ref: F.interpolate(a, size=ref.shape[-2:], mode='bilinear', align_corners=False)
        d3 = self.d3(torch.cat([up(m, e3), e3], 1))
        d2 = self.d2(torch.cat([up(d3, e2), e2], 1))
        d1 = self.d1(torch.cat([up(d2, e1), e1], 1))
        return self.head(d1)[..., :70, :35]
def hour_feats(h): return np.stack([np.sin(2*np.pi*h/24), np.cos(2*np.pi*h/24), np.sin(4*np.pi*h/24), np.cos(4*np.pi*h/24)], 1)
def ridge_design(F, h, mu, sd): return np.concatenate([(F - mu) / sd, hour_feats(h), np.ones((len(F), 1))], 1).astype(np.float64)


@torch.no_grad()
def infer(X,times,art,device=None,batch_size=16):
    X=np.asarray(X,dtype=np.float32); times=np.asarray(times,dtype=str)
    assert X.shape==(len(times),17,13,4) and len(times)>0
    assert len(set(times))==len(times) and np.isfinite(X).all()
    device=device or ('cuda' if torch.cuda.is_available() else 'cpu')
    h=hours_of(times); base=art['clim_base'][h]; out=np.zeros_like(base)
    for cfg in art['models'].values():
        W=windows(X,times,cfg['lags'])
        if cfg['derived']: W=add_derived(W)
        W=((W-cfg['mu'])/cfg['sd']).transpose(0,1,4,2,3).reshape(len(X),-1,17,13)
        m=DownscaleUNet(art['static'],art['grid'],cfg['n_ch'],cfg['width']).to(device).eval()
        for state in cfg['state_dicts']:
            m.load_state_dict(state)
            for i in range(0,len(X),batch_size):
                sl=slice(i,i+batch_size); bb=base[sl]
                bn=torch.as_tensor(((bb-art['y_mu'])/art['y_sd']).transpose(0,3,1,2),device=device)
                x=torch.as_tensor(W[sl],device=device); hh=torch.as_tensor(h[sl],device=device,dtype=torch.float32)
                with torch.autocast(device_type='cuda',dtype=torch.float16,enabled=str(device).startswith('cuda')):
                    a=m(x,hh,bn)
                pred=bb+a.float().permute(0,2,3,1).cpu().numpy()*art['den']; pred[...,0]=np.clip(pred[...,0],0,100)
                out[sl]+=pred*cfg['weight']/len(cfg['state_dicts'])
        del m
    r=art['ridge']; F0=windows(X,times,r['lags']).reshape(len(X),-1)
    rr=(ridge_design(F0,h,r['mu'],r['sd'])@r['coef']).reshape(out.shape)+base
    out+=rr.astype(np.float32)*art['ridge_weight']
    return np.clip(out,art['clip_min'],art['clip_max'])
