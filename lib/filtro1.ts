import { BOLETIM_IDS } from "./boletins"
import type { BoletimId, Noticia } from "./types"

export interface FonteMonitorada {
  fonte: string
  radares: BoletimId[]
}

const SLUGS_SET = new Set<string>(BOLETIM_IDS)

function normalizarChave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

function normalizarUrl(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, "")
}

function normalizarTitulo(titulo: string): string {
  return titulo.trim().toLowerCase().replace(/\s+/g, " ")
}

function filtrarSlugs(lista: unknown): BoletimId[] {
  if (!Array.isArray(lista)) return []
  const vistos = new Set<BoletimId>()
  const resultado: BoletimId[] = []
  for (const item of lista) {
    if (typeof item === "string" && SLUGS_SET.has(item)) {
      const slug = item as BoletimId
      if (!vistos.has(slug)) {
        vistos.add(slug)
        resultado.push(slug)
      }
    }
  }
  return resultado
}

/**
 * Extrai o dicionario MAPA do scripts/gerar_boletim.py e mescla com dou.json e
 * fontes.json para obter a lista oficial de fontes monitoradas e seus Radares
 * permitidos pelo Filtro 1, sem manter uma segunda matriz divergente.
 */
export function parseMapaFiltro1(
  codigoGerarBoletim: string,
  douJson?: unknown,
  fontesJson?: unknown
): FonteMonitorada[] {
  const mapa = new Map<string, BoletimId[]>()

  const matchMapa = codigoGerarBoletim.match(/MAPA\s*=\s*\{([\s\S]*?)\n\}/)
  if (matchMapa) {
    const slugsJson = JSON.stringify(BOLETIM_IDS)
    const corpo = matchMapa[1]
      .replace(/:\s*SLUGS\b/g, `: ${slugsJson}`)
      .trim()

    const jsonTexto = `{${corpo.replace(/,\s*$/, "")}}`
    try {
      const parsed = JSON.parse(jsonTexto) as Record<string, unknown>
      for (const [fonte, radares] of Object.entries(parsed)) {
        mapa.set(fonte, filtrarSlugs(radares))
      }
    } catch {
      // Fallback silencioso: se o formato mudar inesperadamente, retorna vazio
      // em vez de quebrar o portal inteiro.
    }
  }

  // Mescla secoes do DOU (dou.json), assim como gerar_boletim.py faz em runtime.
  if (douJson && typeof douJson === "object") {
    const secoes = (douJson as { secoes?: Record<string, unknown> }).secoes
    if (secoes && typeof secoes === "object") {
      for (const secao of Object.values(secoes)) {
        if (!secao || typeof secao !== "object") continue
        const s = secao as {
          fonte?: unknown
          palavras_chave_nos_radares?: unknown
          orgaos?: unknown
        }
        if (typeof s.fonte !== "string" || !s.fonte.trim()) continue

        const permitidos = new Set<string>()
        if (Array.isArray(s.palavras_chave_nos_radares)) {
          for (const slug of s.palavras_chave_nos_radares) {
            if (typeof slug === "string") permitidos.add(slug)
          }
        }
        if (s.orgaos && typeof s.orgaos === "object") {
          for (const slug of Object.keys(s.orgaos)) {
            permitidos.add(slug)
          }
        }

        const ordenados = BOLETIM_IDS.filter((slug) => permitidos.has(slug))
        mapa.set(s.fonte.trim(), ordenados)
      }
    }
  }

  // Mapeia nomes oficiais com acentuacao a partir de fontes.json, quando disponivel.
  const nomesOficiais = new Map<string, string>()
  if (Array.isArray(fontesJson)) {
    for (const item of fontesJson) {
      if (item && typeof item === "object") {
        const nome = (item as { fonte?: unknown }).fonte
        if (typeof nome === "string" && nome.trim()) {
          nomesOficiais.set(normalizarChave(nome), nome.trim())
        }
      }
    }
  }

  const resultado: FonteMonitorada[] = []
  for (const [fonteBruta, radares] of mapa.entries()) {
    const nomeOficial = nomesOficiais.get(normalizarChave(fonteBruta)) || fonteBruta
    resultado.push({ fonte: nomeOficial, radares })
  }

  return resultado.sort((a, b) => a.fonte.localeCompare(b.fonte, "pt-BR"))
}

export function radaresPermitidosParaFonte(
  fontes: FonteMonitorada[],
  fonte: string
): BoletimId[] {
  const alvo = normalizarChave(fonte)
  const encontrada = fontes.find((f) => normalizarChave(f.fonte) === alvo)
  return encontrada ? encontrada.radares : []
}

export function ehDuplicataNoticia(
  itens: Array<{ noticia: Pick<Noticia, "id" | "url" | "titulo"> }>,
  candidata: Pick<Noticia, "id" | "url" | "titulo">
): boolean {
  const urlCand = normalizarUrl(candidata.url)
  const tituloCand = normalizarTitulo(candidata.titulo)

  return itens.some(({ noticia }) => {
    if (noticia.id === candidata.id) return true
    if (urlCand && normalizarUrl(noticia.url) === urlCand) return true
    if (tituloCand && normalizarTitulo(noticia.titulo) === tituloCand) return true
    return false
  })
}
