import numpy as np

from run_pipeline import smooth_hour_spikes


def test_smooth_replaces_isolated_00z_dip():
    times = np.array(
        [
            "2026120718",
            "2026120719",
            "2026120720",
            "2026120721",
            "2026120722",
            "2026120723",
            "2026120800",
            "2026120801",
            "2026120802",
        ],
        dtype=str,
    )
    pred = np.zeros((len(times), 2, 2, 4), dtype=np.float32)
    # Canal 1 = temperatura Kelvin. Serie suave salvo el 00Z.
    base = np.array([287.0, 286.5, 286.0, 285.5, 285.0, 284.5, 278.0, 284.0, 283.5], dtype=np.float32)
    pred[:, 0, 0, 1] = base
    fixed = smooth_hour_spikes(pred, times, channel=1, min_jump_k=3.0)
    assert abs(float(fixed[6, 0, 0, 1]) - 284.25) < 0.2
    assert float(fixed[5, 0, 0, 1]) == 284.5
    assert float(fixed[7, 0, 0, 1]) == 284.0


def test_smooth_keeps_real_cold_front():
    times = np.array(["2026120722", "2026120723", "2026120800", "2026120801", "2026120802"], dtype=str)
    pred = np.zeros((len(times), 1, 1, 4), dtype=np.float32)
    # Enfriamiento sostenido: no es un pico aislado.
    pred[:, 0, 0, 1] = np.array([290.0, 287.0, 284.0, 281.0, 279.0], dtype=np.float32)
    fixed = smooth_hour_spikes(pred, times, channel=1, min_jump_k=3.0)
    assert float(fixed[2, 0, 0, 1]) == 284.0


def test_smooth_humidity_spike():
    times = np.array(
        ["2026120722", "2026120723", "2026120800", "2026120801", "2026120802"],
        dtype=str,
    )
    pred = np.zeros((len(times), 1, 1, 4), dtype=np.float32)
    pred[:, 0, 0, 0] = np.array([55.0, 58.0, 90.0, 60.0, 62.0], dtype=np.float32)
    fixed = smooth_hour_spikes(pred, times, channel=0, min_jump_k=12.0)
    assert abs(float(fixed[2, 0, 0, 0]) - 59.0) < 0.2


def test_smooth_wind_component_spike():
    times = np.array(
        ["2026120722", "2026120723", "2026120800", "2026120801", "2026120802"],
        dtype=str,
    )
    pred = np.zeros((len(times), 1, 1, 4), dtype=np.float32)
    pred[:, 0, 0, 2] = np.array([1.0, 1.2, 8.0, 1.4, 1.5], dtype=np.float32)
    fixed = smooth_hour_spikes(pred, times, channel=2, min_jump_k=3.0)
    assert abs(float(fixed[2, 0, 0, 2]) - 1.3) < 0.2
