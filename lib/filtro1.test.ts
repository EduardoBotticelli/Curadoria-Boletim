import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { beforeEach, describe, it } from "node:test"
import {
  ehDuplicataNoticia,
  parseMapaFiltro1,
  radaresPermitidosParaFonte,
} from "./filtro1"
import {
  carregarManuais,
  idItemManual,
  itemInicial,
  montarPayloadRevisao,
  salvarManuais,
} from "./revisao"
import type { Noticia } from "./types"

function criarLocalStorageMock() {
  const store = new Map<string, string>()
  return {
    getItem: (chave: string) => (store.has(chave) ? store.get(chave)! : null),
    setItem: (chave: string, valor: string) => {
      store.set(chave, String(valor))
    },
    removeItem: (chave: string) => {
      store.delete(chave)
    },
    clear: () => {
      store.clear()
    },
  }
}

describe("Filtro 1 e inclusao de fonte monitorada", () => {
  beforeEach(() => {
    const ls = criarLocalStorageMock()
    ;(globalThis as unknown as { window: unknown; localStorage: unknown }).window = {
      localStorage: ls,
    }
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = ls
  })

  it("extrai o MAPA do gerar_boletim.py preservando nomes oficiais e DOU", () => {
    const baseAutomacao = path.resolve(process.cwd(), "../boletim-automacao")
    const codigoGerador = fs.readFileSync(
      path.join(baseAutomacao, "scripts/gerar_boletim.py"),
      "utf-8"
    )
    const douJson = JSON.parse(
      fs.readFileSync(path.join(baseAutomacao, "dou.json"), "utf-8")
    )
    const fontesJson = JSON.parse(
      fs.readFileSync(path.join(baseAutomacao, "fontes.json"), "utf-8")
    )

    const fontes = parseMapaFiltro1(codigoGerador, douJson, fontesJson)
    assert.ok(fontes.length >= 40)

    const receita = radaresPermitidosParaFonte(fontes, "Receita Federal | Normas")
    assert.deepEqual(receita, ["direito-tributario"])

    const fazenda = radaresPermitidosParaFonte(fontes, "Ministério da Fazenda | Notícias")
    assert.equal(fazenda.length, 9)

    const spa = radaresPermitidosParaFonte(
      fontes,
      "Secretaria de Prêmios e Apostas | Notícias"
    )
    assert.deepEqual(spa, [])

    const dou1 = radaresPermitidosParaFonte(
      fontes,
      "Diário Oficial da União | Seção 1"
    )
    assert.ok(dou1.length > 0)
  })

  it("detecta duplicatas por URL normalizada e por titulo", () => {
    const existentes = [
      {
        noticia: {
          id: "abc",
          url: "https://www.gov.br/receita/noticia-1/",
          titulo: "Receita publica norma sobre IRPF",
        },
      },
    ]

    assert.equal(
      ehDuplicataNoticia(existentes, {
        id: "outro",
        url: "HTTPS://www.gov.br/receita/noticia-1",
        titulo: "Titulo diferente",
      }),
      true
    )

    assert.equal(
      ehDuplicataNoticia(existentes, {
        id: "outro",
        url: "https://www.gov.br/receita/outra-url",
        titulo: "  Receita   publica norma sobre IRPF ",
      }),
      true
    )

    assert.equal(
      ehDuplicataNoticia(existentes, {
        id: "novo",
        url: "https://www.gov.br/receita/noticia-2",
        titulo: "Nova norma publicada",
      }),
      false
    )
  })

  it("persiste no localStorage e exporta decisao com nome oficial da fonte", () => {
    const noticia: Noticia = {
      id: idItemManual(
        "https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/exemplo",
        "Ministério da Fazenda | Notícias",
        "Nota oficial sobre tributação"
      ),
      fonte: "Ministério da Fazenda | Notícias",
      categoria: "Adicionado manualmente",
      titulo: "Nota oficial sobre tributação",
      data_publicacao: "2026-12-03",
      resumo: "Descrição oficial da publicação.",
      radares_definidos: ["direito-tributario"],
      url: "https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/exemplo",
      origem: "manual",
    }

    salvarManuais("2026-12-03", [noticia])
    const carregadas = carregarManuais("2026-12-03")
    assert.equal(carregadas.length, 1)
    assert.equal(carregadas[0].fonte, "Ministério da Fazenda | Notícias")

    const payload = montarPayloadRevisao(
      [itemInicial(carregadas[0])],
      "2026-12-03",
      [
        "trabalhista-empresarial",
        "societario-ma",
        "mercado-capitais-fundos",
        "regulatorio-oleo-gas",
        "imobiliario-infraestrutura",
        "ambiental-esg",
        "propriedade-intelectual",
        "contencioso-civel",
      ]
    )
    assert.equal(payload.total_aprovados, 1)
    assert.equal(payload.decisoes[0].origem, "manual")
    assert.equal(payload.decisoes[0].fonte, "Ministério da Fazenda | Notícias")
    assert.deepEqual(payload.decisoes[0].radares_finais, ["direito-tributario"])
    assert.equal(
      payload.decisoes[0].noticia?.fonte,
      "Ministério da Fazenda | Notícias"
    )
  })
})
