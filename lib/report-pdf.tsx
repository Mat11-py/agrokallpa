import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import type { Level } from "@/lib/types";

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 36,
    paddingHorizontal: 40,
    fontSize: 10,
    fontFamily: "Helvetica",
    color: "#1A1A1A",
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  brand: { fontSize: 16, fontFamily: "Helvetica-Bold", color: "#0B3D2E" },
  muted: { color: "#5C6B60", fontSize: 9 },
  title: { fontSize: 14, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  section: { marginTop: 14 },
  row: { flexDirection: "row", gap: 8, marginTop: 6 },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    color: "#fff",
  },
  table: { marginTop: 8, borderWidth: 1, borderColor: "#D6D3C8" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#D6D3C8" },
  th: {
    flex: 1,
    padding: 6,
    fontFamily: "Helvetica-Bold",
    backgroundColor: "#F1EEE4",
    fontSize: 9,
  },
  td: { flex: 1, padding: 6, fontSize: 9 },
  footer: { marginTop: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  note: { fontSize: 8, color: "#5C6B60", maxWidth: 340, lineHeight: 1.35 },
  qr: { width: 72, height: 72 },
});

const CHIP: Record<Level, string> = {
  verde: "#1E8E3E",
  amarillo: "#F2B600",
  rojo: "#D93025",
};

export type ReportDayRow = {
  name: string;
  tMin: string;
  tMax: string;
  rain: string;
  risk: string;
};

export type ReportPdfProps = {
  districtName: string;
  cropName: string;
  updatedLabel: string;
  levels: { label: string; level: Level; phrase: string }[];
  days: ReportDayRow[];
  riskHours: string[];
  qrDataUrl: string;
  shareUrl: string;
};

export function ReportPdfDocument(props: ReportPdfProps) {
  return (
    <Document title={`AgroKallpa · ${props.districtName} · ${props.cropName}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>AgroKallpa</Text>
            <Text style={styles.muted}>El clima de tu chacra, noche a noche</Text>
          </View>
          <View>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11 }}>{props.districtName}</Text>
            <Text style={styles.muted}>{props.cropName}</Text>
            <Text style={styles.muted}>{props.updatedLabel}</Text>
          </View>
        </View>

        <Text style={styles.title}>Semáforos</Text>
        {props.levels.map((item) => (
          <View key={item.label} style={{ marginTop: 8 }} wrap={false}>
            <View style={styles.row}>
              <Text style={{ ...styles.chip, backgroundColor: CHIP[item.level] }}>{SEMAFORO_LABEL[item.level]}</Text>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11 }}>{item.label}</Text>
            </View>
            <Text style={{ marginTop: 4, lineHeight: 1.35 }}>{item.phrase}</Text>
          </View>
        ))}

        <View style={styles.section}>
          <Text style={styles.title}>Próximos 3 días</Text>
          <View style={styles.table}>
            <View style={styles.tr}>
              <Text style={styles.th}>Día</Text>
              <Text style={styles.th}>Mín</Text>
              <Text style={styles.th}>Máx</Text>
              <Text style={styles.th}>Lluvia</Text>
              <Text style={styles.th}>Riesgo</Text>
            </View>
            {props.days.map((d) => (
              <View key={d.name} style={styles.tr}>
                <Text style={styles.td}>{d.name}</Text>
                <Text style={styles.td}>{d.tMin}</Text>
                <Text style={styles.td}>{d.tMax}</Text>
                <Text style={styles.td}>{d.rain}</Text>
                <Text style={styles.td}>{d.risk}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.title}>Horas de riesgo</Text>
          {props.riskHours.length ? (
            props.riskHours.map((line) => (
              <Text key={line} style={{ marginTop: 3 }}>
                • {line}
              </Text>
            ))
          ) : (
            <Text style={{ marginTop: 4 }}>Sin horas en Atento o Peligro en esta ventana.</Text>
          )}
        </View>

        <View style={styles.footer}>
          <View>
            <Text style={styles.note}>Umbrales referenciales por cultivo. No son una receta: no nombramos productos ni dosis.</Text>
            <Text style={[styles.note, { marginTop: 6 }]}>{props.shareUrl}</Text>
          </View>
          <Image style={styles.qr} src={props.qrDataUrl} />
        </View>
      </Page>
    </Document>
  );
}
