# Clima por CEP

Aplicação web que recebe um CEP brasileiro e mostra o clima atual da cidade, com uma lista de favoritos persistida em Postgres. É um projeto full-stack pequeno em Next.js, instalável como PWA e publicado a cada push na `main`.

**Produção:** https://clima-por-cep-amber.vercel.app

## Stack

| Camada | Tecnologia |
|---|---|
| Front-end e API | Next.js 16 (App Router), React 19, TypeScript em modo `strict` |
| Estilo | CSS Modules e variáveis CSS, sem biblioteca de UI |
| Banco | Postgres no Neon, via `@neondatabase/serverless` (HTTP) |
| APIs externas | ViaCEP e Open-Meteo (geocodificação e previsão), sem chave |
| Hospedagem | Vercel, com funções em `pdx1` |

## Arquitetura

```mermaid
flowchart LR
  UI["Navegador<br/>app/page.tsx"]
  C["GET /api/clima"]
  F["/api/favoritos<br/>GET, POST, DELETE"]
  V["ViaCEP"]
  G["Open-Meteo<br/>Geocoding"]
  P["Open-Meteo<br/>Forecast"]
  DB[("Neon Postgres")]

  UI --> C
  UI --> F
  C -->|"1. CEP para cidade e UF"| V
  C -->|"2. cidade para coordenadas"| G
  C -->|"3. coordenadas para clima"| P
  F --> DB
```

O navegador só conversa com as rotas da própria aplicação. As três chamadas externas são sequenciais, porque cada uma depende do resultado da anterior.

## Decisões técnicas

- **Cidades homônimas.** A geocodificação busca pelo nome da cidade, e só são aceitos resultados no Brasil cujo estado corresponde à UF do ViaCEP. Assim, `57350-000` resolve para Campo Grande/AL, e não para a capital de MS.
- **Falhas externas.** Cada chamada tem timeout de 8 s e até 3 tentativas em erro de rede. Respostas HTTP de erro não são repetidas e viram `502` com mensagem legível.
- **Limite de requisições.** Cada IP pode fazer até 30 consultas de clima por minuto e 60 operações de favoritos por minuto. Acima disso, a API responde `429` com o cabeçalho `Retry-After`. O contador fica em memória, em `lib/rate-limit.ts`.
- **Cache curto do clima.** Respostas de sucesso de `/api/clima` levam `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`: a CDN serve o mesmo CEP por 5 minutos sem chamar ViaCEP e Open-Meteo de novo. Erros e favoritos não são cacheados.
- **Validação no servidor.** CEP, cidade e UF são validados na API, mesmo quando o cliente já validou.
- **SQL parametrizado.** As consultas usam os tagged templates do driver, sem concatenar a entrada do usuário.
- **Segredo só no servidor.** `DATABASE_URL` é lida por `process.env` em `lib/db.ts`, usado apenas pelas rotas de API.
- **Função perto do banco.** As funções rodam em `pdx1`, e o banco fica em `us-west-2`, ambos no Oregon.
- **Tema claro e escuro.** A página segue `prefers-color-scheme`. O código WMO define o ícone e, com o `is_day`, o `data-ceu` do cartão, que muda de cor por variáveis CSS nos dois temas. O CSS também atende a `prefers-reduced-motion` e `prefers-contrast`.
- **Fonte no próprio site.** A Outfit vem do pacote `@fontsource-variable/outfit`, sem chamada a servidores externos.

## API

Todos os erros têm o formato `{ "erro": "mensagem" }`. Erros `429` vêm com o cabeçalho `Retry-After`, em segundos.

| Rota | Sucesso | Erros |
|---|---|---|
| `GET /api/clima?cep=01001-000` | `200` com o clima atual | `400` CEP inválido · `404` CEP ou cidade não encontrados · `429` limite de requisições · `502` falha em serviço externo |
| `GET /api/favoritos` | `200` com até 50 itens | `429` limite de requisições · `500` falha no banco |
| `POST /api/favoritos` | `201` criado · `200` se o CEP já existia | `400` dados inválidos · `409` limite atingido · `429` limite de requisições · `500` falha no banco |
| `DELETE /api/favoritos?cep=01001000` | `200` removido | `400` CEP inválido · `404` não encontrado · `429` limite de requisições · `500` falha no banco |

Corpo do `POST`:

```json
{ "cep": "01001-000", "cidade": "São Paulo", "uf": "SP" }
```

<details>
<summary>Exemplo de resposta de <code>/api/clima</code></summary>

```json
{
  "cep": "01001-000",
  "cidade": "São Paulo",
  "uf": "SP",
  "bairro": "Sé",
  "atualizadoEm": "2026-12-16T20:00",
  "temperatura": 21.4,
  "sensacao": 24.8,
  "umidade": 95,
  "vento": 4.8,
  "unidades": { "temperatura": "°C", "sensacao": "°C", "umidade": "%", "vento": "km/h" },
  "codigo": 55,
  "dia": false,
  "descricao": "Garoa intensa"
}
```

</details>

## Banco de dados

```sql
CREATE TABLE favoritos (
  id         serial PRIMARY KEY,
  cep        text UNIQUE,
  cidade     text,
  uf         text,
  criado_em  timestamptz DEFAULT now()
);
```

## Estrutura

```text
app/
  page.tsx                  interface (client component)
  page.module.css           estilos da página
  globals.css               tokens de cor e temas do céu
  icone-clima.tsx           ícones SVG por tipo de tempo
  icone-clima.module.css    cores dos ícones
  layout.tsx                metadados e viewport
  manifest.ts               manifesto do PWA
  icone/[tamanho]/route.tsx ícones PNG gerados no build
  api/clima/route.ts        orquestra ViaCEP e Open-Meteo
  api/favoritos/route.ts    leitura, criação e remoção de favoritos
lib/
  cep.ts                    normalização e validação do CEP
  db.ts                     conexão com o Neon
  estados.ts                UFs e comparação sem acentos
  rate-limit.ts             limite de requisições por IP em memória
  weather-codes.ts          códigos WMO em português e tipos de tempo
```

## Como rodar

Requer Node.js 20.9 ou superior e um banco Postgres no Neon com a tabela acima.

```bash
git clone https://github.com/LEUDOLOIOLA/clima-por-cep.git
cd clima-por-cep
npm install
```

Crie um arquivo `.env.local` (ignorado pelo Git) com a conexão *pooled* do Neon:

```bash
DATABASE_URL="sua-connection-string"
```

```bash
npm run dev      # http://localhost:3000
npm run build    # build de produção, com checagem de tipos
```

Sem `DATABASE_URL`, a busca de clima continua funcionando, e só os favoritos retornam erro.

## Publicação

A Vercel está ligada a este repositório: push na `main` publica em produção, e push em outras branches gera um preview. A `DATABASE_URL` fica nas variáveis de ambiente da Vercel. Hoje, previews e produção usam o mesmo banco.

## Limitações conhecidas

- **Sem autenticação.** A lista de favoritos é única e pública: qualquer visitante pode ler, incluir e remover itens.
- **Rate limit por instância.** O contador de requisições fica em memória; na Vercel, cada instância da função conta separado, então o limite efetivo pode ser maior que o configurado.
- **Sem testes automatizados.** O projeto foi verificado com build, checagem de tipos e testes manuais em produção.
- **Sem lockfile.** Parte das dependências de desenvolvimento usa faixas de versão, então a instalação não é totalmente reprodutível.
- **Clima por cidade.** A previsão usa as coordenadas da cidade, não do endereço do CEP.
- **Limite de favoritos não estrito.** Inserções simultâneas podem ultrapassar os 50 itens, porque a contagem não usa trava.
- **PWA sem modo offline.** O app pode ser instalado, mas não tem service worker.

## Próximos passos

1. Autenticação e favoritos por usuário.
2. Testes unitários de `lib/` e testes de integração das rotas, com as APIs externas simuladas.
3. Lockfile versionado e CI com build e testes.
4. Banco separado para os previews.

## Créditos

Dados de clima: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Endereços: [ViaCEP](https://viacep.com.br/).

Projeto de prática de Leudo Loiola na Formação Claude Expert, trilha Vibe Code, com código desenvolvido com o Claude.
