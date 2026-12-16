"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { normalizarCep } from "@/lib/cep";
import styles from "./page.module.css";

type Clima = {
  cep: string;
  cidade: string;
  uf: string;
  bairro: string | null;
  atualizadoEm: string;
  temperatura: number;
  sensacao: number;
  umidade: number;
  vento: number;
  unidades: { temperatura: string; sensacao: string; umidade: string; vento: string };
  codigo: number;
  dia: boolean;
  descricao: string;
};

type Favorito = { id: number; cep: string; cidade: string; uf: string };

const comHifen = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;

const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Põe o hífen enquanto a pessoa digita. */
function formatarCep(texto: string) {
  const d = texto.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? comHifen(d) : d;
}

/** Qual céu pintar no fundo, conforme o código do tempo. */
function ceuDe({ codigo, dia }: Clima) {
  if (codigo >= 95) return "trovoada";
  if (codigo >= 51) return "chuva";
  if (!dia) return "noite";
  return codigo <= 2 ? "limpo" : "nublado";
}

export default function Home() {
  const [cep, setCep] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [clima, setClima] = useState<Clima | null>(null);

  const [favoritos, setFavoritos] = useState<Favorito[]>([]);
  const [erroFavoritos, setErroFavoritos] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregarFavoritos = useCallback(async () => {
    try {
      const resp = await fetch("/api/favoritos", { cache: "no-store" });
      const dados = await resp.json();
      if (resp.ok) setFavoritos(dados.favoritos);
      else setErroFavoritos(dados.erro);
    } catch {
      setErroFavoritos("Não foi possível carregar os favoritos.");
    }
  }, []);

  useEffect(() => {
    void carregarFavoritos();
  }, [carregarFavoritos]);

  const ceu = clima ? ceuDe(clima) : null;
  useEffect(() => {
    const raiz = document.documentElement;
    if (ceu) raiz.dataset.ceu = ceu;
    else delete raiz.dataset.ceu;
  }, [ceu]);

  async function alterarFavorito(url: string, init: RequestInit) {
    setErroFavoritos(null);
    setSalvando(true);
    try {
      const resp = await fetch(url, init);
      const dados = await resp.json();
      if (!resp.ok) setErroFavoritos(dados.erro ?? "Algo deu errado. Tente novamente.");
      else await carregarFavoritos();
    } catch {
      setErroFavoritos("Sem conexão com o servidor. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  function salvarFavorito(c: Clima) {
    return alterarFavorito("/api/favoritos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cep: c.cep, cidade: c.cidade, uf: c.uf }),
    });
  }

  function removerFavorito(cepFavorito: string) {
    return alterarFavorito(`/api/favoritos?cep=${cepFavorito}`, { method: "DELETE" });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    void buscar(cep);
  }

  async function buscar(entrada: string) {
    setErro(null);
    setClima(null);

    const limpo = normalizarCep(entrada);
    if (!limpo) {
      setErro("CEP inválido. Digite 8 números, com ou sem hífen (ex.: 01001-000).");
      return;
    }

    setCarregando(true);
    try {
      const resp = await fetch(`/api/clima?cep=${limpo}`);
      const dados = await resp.json();
      if (!resp.ok) {
        setErro(dados.erro ?? "Algo deu errado. Tente novamente.");
      } else {
        setClima(dados as Clima);
      }
    } catch {
      setErro("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  const jaSalvo = clima !== null && favoritos.some((f) => f.cep === normalizarCep(clima.cep));

  return (
    <div className={styles.page}>
      <form onSubmit={enviar} className={`${styles.busca} ${styles.vidro}`} role="search">
        <label htmlFor="cep" className={styles.oculto}>
          CEP
        </label>
        <input
          id="cep"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Digite um CEP"
          value={cep}
          onChange={(e) => setCep(formatarCep(e.target.value))}
        />
        <button type="submit" disabled={carregando}>
          Buscar
        </button>
      </form>

      <main className={styles.main}>
        <section className={styles.palco} aria-live="polite" aria-busy={carregando}>
          {carregando ? (
            <p className={styles.sub}>Buscando o clima…</p>
          ) : erro ? (
            <p role="alert" className={styles.desc}>
              {erro}
            </p>
          ) : clima ? (
            <>
              <h1>{clima.cidade}</h1>
              <p className={styles.sub}>{[clima.bairro, clima.uf, clima.cep].filter(Boolean).join(" · ")}</p>
              <p className={styles.temp} aria-label={`${numero(clima.temperatura)} ${clima.unidades.temperatura}`}>
                {String(Math.round(clima.temperatura)).replace("-", "−")}
                <span>°</span>
              </p>
              <p className={styles.desc}>{clima.descricao}</p>
              <dl className={styles.dados}>
                <div>
                  <dt>Sensação</dt>
                  <dd>
                    {numero(clima.sensacao)} {clima.unidades.sensacao}
                  </dd>
                </div>
                <div>
                  <dt>Umidade</dt>
                  <dd>
                    {numero(clima.umidade)}
                    {clima.unidades.umidade}
                  </dd>
                </div>
                <div>
                  <dt>Vento</dt>
                  <dd>
                    {numero(clima.vento)} {clima.unidades.vento}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                className={`${styles.salvar} ${styles.vidro}`}
                disabled={salvando}
                onClick={() =>
                  void (jaSalvo ? removerFavorito(clima.cep) : salvarFavorito(clima))
                }
              >
                {salvando ? "Um momento…" : jaSalvo ? "Remover dos favoritos" : "Salvar nos favoritos"}
              </button>
              <p className={styles.sub}>Medição das {clima.atualizadoEm.slice(11, 16)}, horário local</p>
            </>
          ) : (
            <>
              <h1>Clima por CEP</h1>
              <p className={styles.sub}>O tempo agora, em qualquer cidade do Brasil.</p>
            </>
          )}
        </section>

        <section className={styles.favoritos}>
          <h2>Favoritos</h2>
          {erroFavoritos && (
            <p role="alert" className={styles.vazio}>
              {erroFavoritos}
            </p>
          )}
          {favoritos.length === 0 && !erroFavoritos && (
            <p className={styles.vazio}>As cidades que você salvar aparecem aqui.</p>
          )}
          {favoritos.length > 0 && (
            <ul>
              {favoritos.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    className={styles.abrir}
                    disabled={carregando}
                    onClick={() => {
                      setCep(comHifen(f.cep));
                      void buscar(f.cep);
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    {f.cidade}
                    <span>
                      {f.uf} · {comHifen(f.cep)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={styles.remover}
                    disabled={salvando}
                    aria-label={`Remover ${f.cidade}, ${f.uf}, CEP ${comHifen(f.cep)}`}
                    onClick={() => void removerFavorito(f.cep)}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <footer className={styles.footer}>Dados de clima: Open-Meteo.com (CC BY 4.0)</footer>
    </div>
  );
}
