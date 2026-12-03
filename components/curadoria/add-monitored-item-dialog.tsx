"use client"

import { useEffect, useMemo, useState } from "react"
import { NewspaperIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { BOLETINS } from "@/lib/boletins"
import { radaresPermitidosParaFonte, type FonteMonitorada } from "@/lib/filtro1"
import { idItemManual } from "@/lib/revisao"
import type { BoletimId, Noticia } from "@/lib/types"

interface AddMonitoredItemDialogProps {
  fontesMonitoradas: FonteMonitorada[]
  onAdicionar: (noticia: Noticia) => void
  desabilitado?: boolean
}

function dataHojeISO(): string {
  return new Date().toISOString().split("T")[0]
}

export function AddMonitoredItemDialog({
  fontesMonitoradas,
  onAdicionar,
  desabilitado,
}: AddMonitoredItemDialogProps) {
  const [aberto, setAberto] = useState(false)
  const [fonte, setFonte] = useState("")
  const [titulo, setTitulo] = useState("")
  const [url, setUrl] = useState("")
  const [dataPublicacao, setDataPublicacao] = useState<string>("")
  const [descricao, setDescricao] = useState("")
  const [boletinsSelecionados, setBoletinsSelecionados] = useState<BoletimId[]>([])

  useEffect(() => {
    setDataPublicacao(dataHojeISO())
  }, [])

  useEffect(() => {
    if (aberto && !dataPublicacao) {
      setDataPublicacao(dataHojeISO())
    }
  }, [aberto, dataPublicacao])

  const radaresPermitidos = useMemo(
    () => (fonte ? radaresPermitidosParaFonte(fontesMonitoradas, fonte) : []),
    [fontesMonitoradas, fonte]
  )

  function handleFonteChange(novaFonte: string) {
    setFonte(novaFonte)
    const permitidos = new Set(radaresPermitidosParaFonte(fontesMonitoradas, novaFonte))
    setBoletinsSelecionados((atual) => atual.filter((id) => permitidos.has(id)))
  }

  function resetar() {
    setFonte("")
    setTitulo("")
    setUrl("")
    setDataPublicacao(dataHojeISO())
    setDescricao("")
    setBoletinsSelecionados([])
  }

  function toggleBoletim(id: BoletimId) {
    if (!radaresPermitidos.includes(id)) return
    setBoletinsSelecionados((atual) =>
      atual.includes(id) ? atual.filter((b) => b !== id) : [...atual, id]
    )
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const fonteLimpa = fonte.trim()
    const tituloLimpo = titulo.trim()
    const urlLimpa = url.trim()
    const descricaoLimpa = descricao.trim()

    if (!fonteLimpa) {
      toast.error("Selecione uma fonte monitorada")
      return
    }
    if (!tituloLimpo) {
      toast.error("Informe o título")
      return
    }
    if (!urlLimpa) {
      toast.error("Informe a URL oficial")
      return
    }
    if (!descricaoLimpa) {
      toast.error("Informe a descrição")
      return
    }

    const permitidosSet = new Set(radaresPermitidos)
    const radaresValidos = boletinsSelecionados.filter((id) => permitidosSet.has(id))
    if (radaresValidos.length === 0) {
      toast.error("Escolha pelo menos um Radar permitido pelo Filtro 1")
      return
    }

    const novaNoticia: Noticia = {
      id: idItemManual(urlLimpa, fonteLimpa, tituloLimpo),
      fonte: fonteLimpa,
      categoria: "Adicionado manualmente",
      titulo: tituloLimpo,
      data_publicacao: dataPublicacao || dataHojeISO(),
      resumo: descricaoLimpa,
      radares_definidos: radaresValidos,
      url: urlLimpa,
      origem: "manual",
    }

    onAdicionar(novaNoticia)
    toast.success("Notícia de fonte monitorada adicionada")
    resetar()
    setAberto(false)
  }

  const semFontes = fontesMonitoradas.length === 0

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            disabled={desabilitado || semFontes}
            title={
              semFontes
                ? "Lista de fontes monitoradas indisponível no momento"
                : undefined
            }
          />
        }
      >
        <NewspaperIcon />
        Adicionar not&iacute;cia de fonte monitorada
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adicionar not&iacute;cia de fonte monitorada</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="monitored-fonte">Fonte *</Label>
            <select
              id="monitored-fonte"
              value={fonte}
              onChange={(e) => handleFonteChange(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              required
            >
              <option value="">Selecione uma fonte monitorada...</option>
              {fontesMonitoradas.map((item) => (
                <option key={item.fonte} value={item.fonte}>
                  {item.fonte}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="monitored-titulo">T&iacute;tulo *</Label>
            <input
              id="monitored-titulo"
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Ex: Receita Federal publica Instrução Normativa..."
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="monitored-url">URL oficial *</Label>
              <input
                id="monitored-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="https://..."
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="monitored-data">Data da publica&ccedil;&atilde;o</Label>
              <input
                id="monitored-data"
                type="date"
                value={dataPublicacao}
                onChange={(e) => setDataPublicacao(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="monitored-descricao">Descri&ccedil;&atilde;o *</Label>
            <textarea
              id="monitored-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Descrição breve da publicação oficial..."
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Radares permitidos pelo Filtro 1 *</Label>
            {!fonte ? (
              <p className="text-sm text-muted-foreground">
                Selecione uma fonte acima para ver os Radares permitidos pelo Filtro 1.
              </p>
            ) : radaresPermitidos.length === 0 ? (
              <p className="text-sm text-destructive">
                Esta fonte não possui Radares associados no Filtro 1.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {radaresPermitidos.map((id) => {
                  const checkboxId = `monitored-${id}`
                  return (
                    <label
                      key={id}
                      htmlFor={checkboxId}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 hover:bg-accent"
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={boletinsSelecionados.includes(id)}
                        onCheckedChange={() => toggleBoletim(id)}
                      />
                      <span className="text-sm leading-tight">{BOLETINS[id]}</span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!fonte || radaresPermitidos.length === 0}>
              Adicionar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
