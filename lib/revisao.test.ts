import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"
import {
  carregarManuais,
  carregarProgresso,
  carregarRadaresVaziosConfirmados,
  escolherRadares,
  idItemManual,
  itemInicial,
  montarDecisao,
  restaurarItem,
  salvarManuais,
  salvarProgresso,
} from "./revisao"
import type { BoletimId, ItemRevisao, Noticia } from "./types"

function criarLocalStorageMock(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear() {
      dados.clear()
    },
    getItem(chave: string) {
      return dados.has(chave) ? dados.get(chave)! : null
    },
    key(indice: number) {
      return Array.from(dados.keys())[indice] ?? null
    },
    removeItem(chave: string) {
      dados.delete(chave)
    },
    setItem(chave: string, valor: string) {
      dados.set(chave, String(valor))
    },
  }
}

function criarNoticia(
  id: string,
  radares: BoletimId[],
  origem: Noticia["origem"] = "scraper"
): Noticia {
  return {
    id,
    fonte: "Fonte Teste",
    categoria: "Geral",
    titulo: `Noticia ${id}`,
    data_publicacao: "2026-12-02",
    resumo: `Resumo ${id}`,
    radares_definidos: radares,
    url: `https://exemplo.gov.br/${id}`,
    origem,
  }
}

function aplicarProgresso(
  itens: ItemRevisao[],
  dataExecucao: string
): ItemRevisao[] {
  const progresso = carregarProgresso(dataExecucao)
  return itens.map((item) => {
    const salvo = progresso[item.noticia.id]
    if (!salvo) return item
    return {
      ...item,
      status: salvo.status,
      boletinsFinais: salvo.boletinsFinais as BoletimId[],
    }
  })
}

describe("persistencia local da revisao (lib/revisao.ts)", () => {
  const DATA = "2026-12-02"

  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      value: criarLocalStorageMock(),
      configurable: true,
      writable: true,
    })
  })

  it("salva apenas decisoes humanas explicitas (ajustado e rejeitado)", () => {
    const aprovado = itemInicial(criarNoticia("n1", ["direito-tributario"]))
    const semRadar = itemInicial(criarNoticia("n2", []))
    const ajustado = escolherRadares(
      itemInicial(criarNoticia("n3", ["direito-tributario"])),
      ["ambiental-esg"]
    )
    const rejeitado = escolherRadares(
      itemInicial(criarNoticia("n4", ["societario-ma"])),
      []
    )
    const atribuido = escolherRadares(
      itemInicial(criarNoticia("n5", [])),
      ["regulatorio-oleo-gas"]
    )

    salvarProgresso(DATA, [aprovado, semRadar, ajustado, rejeitado, atribuido], [
      "contencioso-civel",
    ])

    const bruto = JSON.parse(localStorage.getItem("curadoria-progresso-v2") || "{}")
    assert.deepEqual(Object.keys(bruto.itens).sort(), ["n3", "n4", "n5"])
    assert.equal(bruto.itens.n3.status, "ajustado")
    assert.equal(bruto.itens.n4.status, "rejeitado")
    assert.equal(bruto.itens.n5.status, "ajustado")
    assert.deepEqual(carregarRadaresVaziosConfirmados(DATA), ["contencioso-civel"])
  })

  it("ignora classificacoes automaticas e status obsoletos ao ler localStorage antigo", () => {
    localStorage.setItem(
      "curadoria-progresso-v2",
      JSON.stringify({
        data_execucao: DATA,
        atualizado_em: "2026-12-02T15:10:00.000Z",
        itens: {
          "it-antigo-sem-radar": { status: "sem_radar", boletinsFinais: [] },
          "it-antigo-aprovado": {
            status: "aprovado",
            boletinsFinais: ["direito-tributario"],
          },
          "it-antigo-pendente": {
            status: "pendente",
            boletinsFinais: ["ambiental-esg"],
          },
          "it-humano-ajustado": {
            status: "ajustado",
            boletinsFinais: ["ambiental-esg"],
          },
          "it-humano-rejeitado": { status: "rejeitado", boletinsFinais: [] },
        },
        radares_vazios_confirmados: ["propriedade-intelectual"],
      })
    )

    const restaurado = carregarProgresso(DATA)
    assert.deepEqual(Object.keys(restaurado).sort(), [
      "it-humano-ajustado",
      "it-humano-rejeitado",
    ])
    assert.equal(restaurado["it-humano-ajustado"].status, "ajustado")
    assert.deepEqual(restaurado["it-humano-ajustado"].boletinsFinais, ["ambiental-esg"])
    assert.equal(restaurado["it-humano-rejeitado"].status, "rejeitado")
    assert.deepEqual(carregarRadaresVaziosConfirmados(DATA), [
      "propriedade-intelectual",
    ])
  })

  it("nao sobrescreve reprocessamento do mesmo dia quando itens nao foram tocados", () => {
    const rodada1 = [
      itemInicial(criarNoticia("zona-franca", [])),
      itemInicial(criarNoticia("cop31", [])),
      itemInicial(criarNoticia("retirada-humana", ["direito-tributario"])),
    ]
    rodada1[2] = escolherRadares(rodada1[2], [])

    salvarProgresso(DATA, rodada1, ["trabalhista-empresarial"])

    const rodada2 = [
      itemInicial(
        criarNoticia("zona-franca", ["direito-tributario", "regulatorio-oleo-gas"])
      ),
      itemInicial(criarNoticia("cop31", ["ambiental-esg", "regulatorio-oleo-gas"])),
      itemInicial(criarNoticia("retirada-humana", ["direito-tributario"])),
    ]

    const aposRecarregar = aplicarProgresso(rodada2, DATA)

    assert.equal(aposRecarregar[0].status, "aprovado")
    assert.deepEqual(aposRecarregar[0].boletinsFinais, [
      "direito-tributario",
      "regulatorio-oleo-gas",
    ])
    assert.equal(aposRecarregar[1].status, "aprovado")
    assert.deepEqual(aposRecarregar[1].boletinsFinais, [
      "ambiental-esg",
      "regulatorio-oleo-gas",
    ])
    assert.equal(aposRecarregar[2].status, "rejeitado")
    assert.deepEqual(aposRecarregar[2].boletinsFinais, [])
    assert.deepEqual(carregarRadaresVaziosConfirmados(DATA), [
      "trabalhista-empresarial",
    ])
  })

  it("remove o item do progresso ao restaurar (Desfazer) para acompanhar o boletim.json", () => {
    const original = itemInicial(criarNoticia("enel", ["regulatorio-oleo-gas"]))
    const retirado = escolherRadares(original, [])

    salvarProgresso(DATA, [retirado])
    assert.equal(carregarProgresso(DATA).enel.status, "rejeitado")

    const restaurado = restaurarItem(retirado)
    assert.equal(restaurado.status, "aprovado")

    salvarProgresso(DATA, [restaurado])
    assert.equal(carregarProgresso(DATA).enel, undefined)

    const reprocessado = [
      itemInicial(
        criarNoticia("enel", ["regulatorio-oleo-gas", "imobiliario-infraestrutura"])
      ),
    ]
    const aposRecarregar = aplicarProgresso(reprocessado, DATA)
    assert.equal(aposRecarregar[0].status, "aprovado")
    assert.deepEqual(aposRecarregar[0].boletinsFinais, [
      "regulatorio-oleo-gas",
      "imobiliario-infraestrutura",
    ])
  })

  it("preserva noticias manuais e edicoes de titulo e resumo", () => {
    const idManual = idItemManual(
      "https://manual.exemplo.com/1",
      "Manual",
      "Noticia manual"
    )
    const manual = criarNoticia(idManual, ["societario-ma"], "manual")
    salvarManuais(DATA, [manual])

    const manuaisRestaurados = carregarManuais(DATA)
    assert.equal(manuaisRestaurados.length, 1)
    assert.equal(manuaisRestaurados[0].id, idManual)

    const itemEditado: ItemRevisao = {
      ...itemInicial(manual),
      tituloEditado: "Titulo editado",
      resumoEditado: "Resumo editado",
    }
    const decisao = montarDecisao(itemEditado)
    assert.equal(decisao.status, "aprovado")
    assert.equal(decisao.titulo_editado, "Titulo editado")
    assert.equal(decisao.resumo_editado, "Resumo editado")
    assert.deepEqual(decisao.boletins, ["societario-ma"])
  })
})
