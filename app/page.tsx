"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { normalizarCep } from "@/lib/cep";
import { tipoDeTempo, type TipoDeTempo } from "@/lib/weather-codes";
import { IconeClima } from "./icone-clima";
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

/** O que falta para o CEP ficar completo, ou null se já dá para buscar. */
function problemaDoCep(entrada: string) {
  const digitos = entrada.replace(/\D/g, "").length;
  if (digitos === 0) return "Digite um CEP para buscar.";
  if (digitos < 8) {
    const faltam = 8 - digitos;
    return `CEP incompleto: ${faltam === 1 ? "falta 1 número" : `faltam ${faltam} números`}.`;
  }
  return normalizarCep(entrada) ? null : "CEP inválido. Use o formato 00000-000.";
}

const CEUS: Record<TipoDeTempo, string> = {
  limpo: "limpo", parcial: "limpo",
  nublado: "nublado", nevoeiro: "nublado", desconhecido: "nublado",
  garoa: "chuva", chuva: "chuva", pancadas: "chuva", congelante: "chuva",
  neve: "neve",
  trovoada: "trovoada", granizo: "trovoada",
};

/** Qual céu pintar no cartão, conforme o tipo de tempo. */
function ceuDe({ codigo, dia }: Clima) {
  const ceu = CEUS[tipoDeTempo(codigo)];
  return ceu === "limpo" && !dia ? "noite" : ceu;
}

export default function Home() {
  const [cep, setCep] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erroCep, setErroCep] = useState<string | null>(null);
  const [erro, setErro] = useState<{ mensagem: string; repetir: boolean } | null>(null);
  const [ultimoCep, setUltimoCep] = useState("");
  const [clima, setClima] = useState<Clima | null>(null);

  const [favoritos, setFavoritos] = useState<Favorito[]>([]);
  const [erroFavoritos, setErroFavoritos] = useState<string | null>(null);
  const [carregandoFavoritos, setCarregandoFavoritos] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const campoCep = useRef<HTMLInputElement>(null);

  const carregarFavoritos = useCallback(async () => {
    try {
      const resp = await fetch("/api/favoritos", { cache: "no-store" });
      const dados = await resp.json();
      if (resp.ok) setFavoritos(dados.favoritos);
      else setErroFavoritos(dados.erro);
    } catch {
      setErroFavoritos("Não foi possível carregar os favoritos.");
    } finally {
      setCarregandoFavoritos(false);
    }
  }, []);

  useEffect(() => {
    void carregarFavoritos();
  }, [carregarFavoritos]);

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

  function recarregarFavoritos() {
    setErroFavoritos(null);
    setCarregandoFavoritos(true);
    void carregarFavoritos();
  }

  function digitarCep(e: ChangeEvent<HTMLInputElement>) {
    const campo = e.target;
    const formatado = formatarCep(campo.value);
    // Mantém o cursor no lugar ao corrigir um número no meio do CEP.
    const antes = campo.value.slice(0, campo.selectionStart ?? campo.value.length).replace(/\D/g, "").length;
    const cursor = antes > 5 ? antes + 1 : antes;
    campo.value = formatado;
    campo.setSelectionRange(cursor, cursor);
    setCep(formatado);
    setErroCep(null);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const problema = problemaDoCep(cep);
    setErroCep(problema);
    if (problema) {
      campoCep.current?.focus();
      return;
    }
    // No celular, fecha o teclado para o resultado aparecer.
    if (window.matchMedia("(pointer: coarse)").matches) campoCep.current?.blur();
    void buscar(cep);
  }

  async function buscar(entrada: string) {
    const limpo = normalizarCep(entrada);
    if (!limpo) return;
    setErroCep(null);
    setErro(null);
    setClima(null);
    setUltimoCep(limpo);

    setCarregando(true);
    try {
      const resp = await fetch(`/api/clima?cep=${limpo}`);
      const dados = await resp.json();
      if (!resp.ok) {
        setErro({
          mensagem: dados.erro ?? "Algo deu errado. Tente novamente.",
          // Repetir só ajuda quando a falha é do serviço, não do CEP.
          repetir: resp.status >= 500,
        });
      } else {
        setClima(dados as Clima);
      }
    } catch {
      setErro({
        mensagem: "Sem conexão com o servidor. Verifique sua internet e tente novamente.",
        repetir: true,
      });
    } finally {
      setCarregando(false);
    }
  }

  const jaSalvo = clima !== null && favoritos.some((f) => f.cep === normalizarCep(clima.cep));

  const semFavoritos = favoritos.length === 0 && !erroFavoritos;

  return (
    <div className={styles.page}>
      <header className={styles.topo}>
        <h1>Clima por CEP</h1>
        <form onSubmit={enviar} className={styles.busca} role="search" noValidate>
          <label htmlFor="cep">CEP</label>
          <div className={styles.campo}>
            <input
              ref={campoCep}
              id="cep"
              type="text"
              inputMode="numeric"
              enterKeyHint="search"
              autoComplete="postal-code"
              placeholder="00000-000"
              value={cep}
              onChange={digitarCep}
              aria-invalid={erroCep !== null}
              aria-describedby={erroCep ? "erro-cep" : undefined}
            />
            <button type="submit" disabled={carregando}>
              Buscar
            </button>
          </div>
          {erroCep && (
            <p id="erro-cep" role="alert" className={styles.erroCep}>
              {erroCep}
            </p>
          )}
        </form>
      </header>

      <main className={styles.main}>
        <section
          className={styles.cartao}
          data-ceu={clima ? ceuDe(clima) : undefined}
          aria-label="Clima agora"
          aria-live="polite"
          aria-busy={carregando}
        >
          {carregando ? (
            <div className={styles.aviso}>
              <span className={styles.girando} aria-hidden="true" />
              <h2>Buscando o clima…</h2>
              <p>Consultando o CEP {comHifen(ultimoCep)}.</p>
            </div>
          ) : erro ? (
            <div className={styles.aviso} role="alert">
              <h2>{erro.repetir ? "Não deu para buscar o clima" : "Não encontramos esse lugar"}</h2>
              <p>{erro.mensagem}</p>
              {erro.repetir ? (
                <button type="button" className={styles.secundario} onClick={() => void buscar(ultimoCep)}>
                  Tentar de novo
                </button>
              ) : (
                <p>Você buscou {comHifen(ultimoCep)}. Confira os números.</p>
              )}
            </div>
          ) : clima ? (
            <>
              <div className={styles.local}>
                <h2>{clima.cidade}</h2>
                <p>{[clima.bairro, clima.uf, clima.cep].filter(Boolean).join(" · ")}</p>
              </div>
              <div className={styles.agora}>
                <p className={styles.temp}>
                  <span aria-hidden="true">{String(Math.round(clima.temperatura)).replace("-", "−")}°</span>
                  <span className={styles.oculto}>
                    {numero(clima.temperatura)} {clima.unidades.temperatura}
                  </span>
                </p>
                <IconeClima tipo={tipoDeTempo(clima.codigo)} dia={clima.dia} className={styles.icone} />
              </div>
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
              <div className={styles.rodapeCartao}>
                <button
                  type="button"
                  className={styles.secundario}
                  disabled={salvando}
                  onClick={() => void (jaSalvo ? removerFavorito(clima.cep) : salvarFavorito(clima))}
                >
                  {salvando ? "Um momento…" : jaSalvo ? "Remover dos favoritos" : "Salvar nos favoritos"}
                </button>
                <p>Medição das {clima.atualizadoEm.slice(11, 16)}, horário local</p>
              </div>
            </>
          ) : (
            <div className={styles.aviso}>
              <IconeClima tipo="parcial" dia className={styles.icone} />
              <h2>Como está o tempo aí?</h2>
              <p>Digite um CEP para ver o clima agora na cidade.</p>
            </div>
          )}
        </section>

        <section className={styles.favoritos} aria-labelledby="titulo-favoritos">
          <h2 id="titulo-favoritos">Favoritos</h2>
          {erroFavoritos && (
            <div role="alert" className={styles.vazio}>
              <p>{erroFavoritos}</p>
              <button type="button" className={styles.secundario} onClick={recarregarFavoritos}>
                Atualizar lista
              </button>
            </div>
          )}
          {semFavoritos && (
            <div className={styles.vazio} role="status">
              {carregandoFavoritos ? (
                <p>Carregando favoritos…</p>
              ) : (
                <>
                  <p>
                    <strong>Nenhum favorito ainda.</strong>
                  </p>
                  <p>Busque um CEP e toque em “Salvar nos favoritos” para guardar a cidade aqui.</p>
                </>
              )}
            </div>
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
