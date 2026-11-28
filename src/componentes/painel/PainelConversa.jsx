import { useCallback, useEffect, useRef, useState } from 'react'
import { AvisoConsulta } from '../interface/AvisoConsulta'
import { IconeEnviar, IconeFechar, IconeLixeira, IconeWhatsApp } from './IconesPainel'
import {
  buscarMensagensConversa,
  buscarSaidaPendente,
  enviarMensagem,
  finalizarAtendimento,
  formatarDataAtendimento,
  statusAtendimento,
} from '../../servicos/historico'

const INTERVALO_ATUALIZACAO_MS = 5000

// A fila costuma esvaziar em segundos. Passou disso, quem entrega não está de
// pé: n8n fora do ar, fluxo despublicado ou Evolution API sem responder. Sem
// este aviso a secretaria escreve, lê "na fila" e não descobre que a mensagem
// não chegou ao aluno.
const LIMIAR_FILA_PARADA_MS = 60000

function esperaEmTexto(ms) {
  const minutos = Math.floor(ms / 60000)
  if (minutos < 60) return `${minutos} min`
  const horas = Math.floor(minutos / 60)
  if (horas < 24) return `${horas} h`
  return `${Math.floor(horas / 24)} dia(s)`
}

function TextoWhatsApp({ texto }) {
  return texto.split(/(\*[^*\n]+\*)/g).map((parte, indice) => (
    /^\*[^*\n]+\*$/.test(parte) ? <strong key={indice}>{parte.slice(1, -1)}</strong> : parte
  ))
}

const estiloMensagem = {
  usuario: { rotulo: 'Aluno', lado: 'justify-end', balao: 'rounded-tr-sm bg-emerald-400 text-ink', detalhe: 'text-slate-700' },
  bot: { rotulo: 'Bot', lado: 'justify-start', balao: 'rounded-tl-sm bg-superficie text-slate-700', detalhe: 'text-slate-400' },
  atendente: { rotulo: 'Secretaria', lado: 'justify-start', balao: 'rounded-tl-sm bg-sky-100 text-slate-800', detalhe: 'text-slate-500' },
}

const rotuloFila = {
  pendente: 'na fila',
  enviando: 'enviando...',
  erro: 'não foi entregue',
}

export function PainelConversa({ atendimento, aoFechar, aoAtualizar, aoExcluir, excluindo = false, erroExclusao = null }) {
  const [mensagens, definirMensagens] = useState([])
  const [fila, definirFila] = useState([])
  const [carregandoInicial, definirCarregandoInicial] = useState(true)
  const [erroCarregar, definirErroCarregar] = useState(null)
  const [versao, definirVersao] = useState(0)

  const [rascunho, definirRascunho] = useState('')
  const [enviando, definirEnviando] = useState(false)
  const [erroEnvio, definirErroEnvio] = useState(null)

  const [finalizando, definirFinalizando] = useState(false)
  const [erroFinalizar, definirErroFinalizar] = useState(null)

  const fimDaLista = useRef(null)
  const status = statusAtendimento[atendimento.status]
  const aguardando = atendimento.status === 'encaminhada'

  // Recalculado a cada ciclo de atualização, porque definirFila entrega uma
  // lista nova a cada 5 segundos e a tela redesenha junto.
  const agora = Date.now()
  const esperaDaFila = (item) => {
    const criada = new Date(item.criadaEm).getTime()
    return Number.isFinite(criada) ? Math.max(agora - criada, 0) : 0
  }
  const filaParada = fila.filter(
    (item) => (item.status === 'pendente' || item.status === 'enviando') && esperaDaFila(item) > LIMIAR_FILA_PARADA_MS,
  )
  const esperaMaisAntiga = filaParada.reduce((maior, item) => Math.max(maior, esperaDaFila(item)), 0)

  const recarregar = useCallback(() => definirVersao((atual) => atual + 1), [])

  // Atualiza sozinho enquanto a gaveta está aberta: é assim que a resposta sai
  // de "enviando..." para entregue, e que a réplica do aluno aparece sem F5.
  useEffect(() => {
    let ativo = true
    let emVoo = false
    definirCarregandoInicial(true)

    async function ciclo() {
      if (emVoo) return
      emVoo = true
      try {
        const [lista, pendentes] = await Promise.all([
          buscarMensagensConversa(atendimento.id),
          buscarSaidaPendente(atendimento.id),
        ])
        if (!ativo) return
        definirMensagens(lista)
        definirFila(pendentes)
        definirErroCarregar(null)
      } catch (falha) {
        if (ativo) definirErroCarregar(falha)
      } finally {
        emVoo = false
        if (ativo) definirCarregandoInicial(false)
      }
    }

    ciclo()
    const temporizador = setInterval(ciclo, INTERVALO_ATUALIZACAO_MS)

    return () => {
      ativo = false
      clearInterval(temporizador)
    }
  }, [atendimento.id, versao])

  useEffect(() => {
    function aoPressionarEsc(evento) {
      if (evento.key === 'Escape') aoFechar()
    }

    document.addEventListener('keydown', aoPressionarEsc)
    return () => document.removeEventListener('keydown', aoPressionarEsc)
  }, [aoFechar])

  useEffect(() => {
    fimDaLista.current?.scrollIntoView({ block: 'end' })
  }, [mensagens.length, fila.length])

  async function finalizar() {
    definirFinalizando(true)
    definirErroFinalizar(null)
    try {
      await finalizarAtendimento(atendimento.id)
      aoAtualizar?.()
    } catch (falha) {
      definirErroFinalizar(falha.message ?? 'Erro desconhecido')
    } finally {
      definirFinalizando(false)
    }
  }

  async function responder(evento) {
    evento?.preventDefault()
    const texto = rascunho.trim()
    if (!texto || enviando) return

    definirEnviando(true)
    definirErroEnvio(null)
    try {
      await enviarMensagem(atendimento.id, texto)
      definirRascunho('')
      recarregar()
      aoAtualizar?.()
    } catch (falha) {
      definirErroEnvio(falha.message ?? 'Erro desconhecido')
    } finally {
      definirEnviando(false)
    }
  }

  function aoDigitar(evento) {
    if (evento.key === 'Enter' && !evento.shiftKey) {
      evento.preventDefault()
      responder()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-sm">
      <button type="button" aria-label="Fechar" onClick={aoFechar} className="absolute inset-0 cursor-default" />
      <aside role="dialog" aria-modal="true" aria-labelledby="titulo-conversa" className="relative z-10 flex h-full w-full max-w-xl flex-col bg-superficie shadow-2xl">
        <div className="border-b border-slate-100 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="titulo-conversa" className="titulo-display text-lg text-slate-900">{atendimento.nome}</h2>
              <p className="mt-0.5 text-sm text-slate-500">{atendimento.telefone} · {atendimento.tema} · iniciada em {formatarDataAtendimento(atendimento.iniciadaEm)}</p>
            </div>
            <button type="button" onClick={aoFechar} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label="Fechar">
              <IconeFechar className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${status.classes}`}>{status.rotulo}</span>
            <div className="ml-auto flex flex-wrap gap-2">
              {atendimento.linkWhatsapp && (
                <a href={atendimento.linkWhatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100">
                  <IconeWhatsApp className="h-4 w-4" />Abrir no WhatsApp
                </a>
              )}
              {aguardando && (
                <button type="button" onClick={finalizar} disabled={finalizando} className="rounded-lg bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-emerald-300 disabled:cursor-wait disabled:opacity-60">
                  {finalizando ? 'Salvando...' : 'Marcar como resolvido'}
                </button>
              )}
              {aoExcluir && (
                <button type="button" onClick={aoExcluir} disabled={excluindo} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-60">
                  <IconeLixeira className="h-4 w-4" />{excluindo ? 'Excluindo...' : 'Excluir conversa'}
                </button>
              )}
            </div>
          </div>

          {aguardando && (
            <p className="mt-3 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs leading-5 text-red-600">
              Esta conversa aguarda atendimento humano e o bot fica em silêncio com o aluno por até 24 horas sem conversa. Responda na caixa abaixo e, ao terminar, marque como resolvido para o bot voltar a atender.
            </p>
          )}
          {filaParada.length > 0 && (
            <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-700">
              <strong className="font-semibold">A entrega parece estar parada.</strong>{' '}
              {filaParada.length === 1 ? 'Uma resposta está' : `${filaParada.length} respostas estão`} na fila há {esperaEmTexto(esperaMaisAntiga)} e ainda não {filaParada.length === 1 ? 'saiu' : 'saíram'} pelo WhatsApp. Nada foi perdido: a fila é esvaziada sozinha quando o serviço de envio voltar. Se continuar assim, avise o responsável técnico e, se o aluno precisar da resposta agora, use o botão Abrir no WhatsApp.
            </p>
          )}
          {erroFinalizar && <p role="alert" className="mt-3 text-xs text-red-600">Não foi possível finalizar: {erroFinalizar}</p>}
          {erroExclusao && <p role="alert" className="mt-3 text-xs text-red-600">Não foi possível excluir: {erroExclusao}</p>}
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50 px-6 py-5">
          <AvisoConsulta carregando={carregandoInicial} erro={erroCarregar} aoTentarNovamente={recarregar}>
            {mensagens.length === 0 && fila.length === 0 && (
              <p className="py-12 text-center text-sm text-slate-400">Nenhuma mensagem registrada.</p>
            )}
            <ol className="space-y-3">
              {mensagens.map((mensagem) => {
                const estilo = estiloMensagem[mensagem.autor] ?? estiloMensagem.bot
                return (
                  <li key={mensagem.id} className={`flex ${estilo.lado}`}>
                    <div className={`max-w-[85%] rounded-lg px-4 py-2.5 text-sm leading-6 ${estilo.balao}`}>
                      <p className="whitespace-pre-wrap break-words"><TextoWhatsApp texto={mensagem.texto} /></p>
                      <p className={`mt-1 flex flex-wrap items-center gap-x-2 text-[11px] ${estilo.detalhe}`}>
                        <span>{estilo.rotulo} · {formatarDataAtendimento(mensagem.enviadaEm)}</span>
                        {mensagem.usouRag && <span className="rounded bg-sky-50 px-1.5 font-semibold text-sky-700">editais</span>}
                        {mensagem.encaminhada && <span className="rounded bg-red-50 px-1.5 font-semibold text-red-600">encaminhou para humano</span>}
                      </p>
                    </div>
                  </li>
                )
              })}

              {fila.map((item) => {
                const falhou = item.status === 'erro'
                const parada = filaParada.includes(item)
                const moldura = falhou
                  ? 'border-red-300 bg-red-50 text-slate-800'
                  : parada
                    ? 'border-amber-300 bg-amber-50 text-slate-800'
                    : 'border-sky-300 bg-sky-50/60 text-slate-700'
                return (
                  <li key={item.id} className="flex justify-start">
                    <div className={`max-w-[85%] rounded-lg rounded-tl-sm border border-dashed px-4 py-2.5 text-sm leading-6 ${moldura}`}>
                      <p className="whitespace-pre-wrap break-words"><TextoWhatsApp texto={item.texto} /></p>
                      <p className={`mt-1 flex flex-wrap items-center gap-x-2 text-[11px] ${falhou ? 'text-red-600' : parada ? 'text-amber-700' : 'text-slate-500'}`}>
                        <span>
                          Secretaria · {rotuloFila[item.status] ?? item.status}
                          {parada && ` há ${esperaEmTexto(esperaDaFila(item))}`}
                        </span>
                        {falhou && item.erro && <span className="font-semibold">{item.erro}</span>}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
            <div ref={fimDaLista} />
          </AvisoConsulta>
        </div>

        <form onSubmit={responder} className="border-t border-slate-100 bg-superficie px-6 py-4">
          <label htmlFor="resposta-secretaria" className="sr-only">Responder ao aluno</label>
          <div className="flex items-end gap-3">
            <textarea
              id="resposta-secretaria"
              value={rascunho}
              onChange={(evento) => definirRascunho(evento.target.value)}
              onKeyDown={aoDigitar}
              disabled={enviando}
              rows={2}
              maxLength={4000}
              placeholder="Escreva a resposta e pressione Enter para enviar"
              className="max-h-40 min-h-[2.75rem] flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-superficie focus:ring-4 focus:ring-emerald-500/10 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={enviando || !rascunho.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-ink transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconeEnviar className="h-4 w-4" />
              {enviando ? 'Enviando...' : 'Enviar'}
            </button>
          </div>

          <p className="mt-2 text-[11px] leading-5 text-slate-400">
            Shift+Enter quebra a linha. A mensagem entra numa fila e sai pelo WhatsApp em alguns segundos; enquanto você atende, o bot fica em silêncio com este aluno.
          </p>
          {erroEnvio && <p role="alert" className="mt-1 text-xs text-red-600">Não foi possível enviar: {erroEnvio}</p>}
        </form>
      </aside>
    </div>
  )
}
