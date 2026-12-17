import type { TipoDeTempo } from "@/lib/weather-codes";
import styles from "./icone-clima.module.css";

const NUVEM = "M30 70a16 16 0 0 1-1.5-31.9A23 23 0 0 1 73 35.5 17.5 17.5 0 0 1 72 70Z";

function Sol({ cx = 48, cy = 48, r = 17 }) {
  const raios = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <g className={styles.sol}>
      <circle cx={cx} cy={cy} r={r} />
      {raios.map((a) => (
        <path key={a} d={`M${cx} ${cy - r - 7}v-7`} transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
    </g>
  );
}

function Nuvem({ y = 0 }) {
  return <path className={styles.nuvem} d={NUVEM} transform={`translate(0 ${y})`} />;
}

/** Traços de chuva: quanto mais longos, mais forte parece. */
function Gotas({ xs, altura }: { xs: number[]; altura: number }) {
  return (
    <g className={styles.gota}>
      {xs.map((x) => (
        <path key={x} d={`M${x} 69l${-altura / 3} ${altura}`} />
      ))}
    </g>
  );
}

function Flocos({ xs, y = 76 }: { xs: number[]; y?: number }) {
  return (
    <g className={styles.floco}>
      {xs.map((x, i) => (
        <path
          key={x}
          transform={`translate(${x} ${y + (i % 2) * 8})`}
          d="M0-5V5M-4.3-2.5L4.3 2.5M-4.3 2.5L4.3-2.5"
        />
      ))}
    </g>
  );
}

function Raio() {
  return <path className={styles.raio} d="M52 54L38 74h10l-4 17 17-23H50l7-14Z" />;
}

const LUA = "M60 62A25 25 0 1 1 46 18a20 20 0 0 0 14 44Z";

function Desenho({ tipo, dia }: { tipo: TipoDeTempo; dia: boolean }) {
  switch (tipo) {
    case "limpo":
      return dia ? <Sol /> : <path className={styles.lua} d={LUA} transform="translate(5 8)" />;
    case "parcial":
      return (
        <>
          {dia ? (
            <Sol cx={62} cy={34} r={14} />
          ) : (
            <path className={styles.lua} d={LUA} transform="translate(34 2) scale(.75)" />
          )}
          <Nuvem y={10} />
        </>
      );
    case "nublado":
      return (
        <>
          <path className={styles.nuvemFundo} d={NUVEM} transform="translate(26 4) scale(.75)" />
          <Nuvem y={10} />
        </>
      );
    case "nevoeiro":
      return (
        <>
          <Nuvem y={-10} />
          <path className={styles.nevoa} d="M20 70h44M74 70h4M30 80h48M18 80h2M24 90h38" />
        </>
      );
    case "garoa":
      return (
        <>
          <Gotas xs={[34, 50, 66]} altura={7} />
          <Nuvem y={-8} />
        </>
      );
    case "chuva":
      return (
        <>
          <Gotas xs={[32, 45, 58, 71]} altura={19} />
          <Nuvem y={-8} />
        </>
      );
    case "pancadas":
      return (
        <>
          {dia && <Sol cx={64} cy={32} r={12} />}
          <Gotas xs={[34, 51, 68]} altura={19} />
          <Nuvem y={-5} />
        </>
      );
    case "congelante":
      return (
        <>
          <Gotas xs={[34, 68]} altura={17} />
          <Flocos xs={[49]} y={78} />
          <Nuvem y={-8} />
        </>
      );
    case "neve":
      return (
        <>
          <Flocos xs={[32, 49, 66]} />
          <Nuvem y={-8} />
        </>
      );
    case "trovoada":
      return (
        <>
          <Nuvem y={-8} />
          <Raio />
        </>
      );
    case "granizo":
      return (
        <>
          <g className={styles.granizo}>
            <circle cx="28" cy="74" r="4" />
            <circle cx="70" cy="74" r="4" />
            <circle cx="64" cy="87" r="4" />
          </g>
          <Nuvem y={-8} />
          <Raio />
        </>
      );
    default:
      return <Nuvem />;
  }
}

/** Decorativo: a descrição do tempo aparece em texto ao lado. */
export function IconeClima({ tipo, dia, className }: { tipo: TipoDeTempo; dia: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} data-tipo={tipo} aria-hidden="true">
      <Desenho tipo={tipo} dia={dia} />
    </svg>
  );
}
