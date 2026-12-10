import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeftIcon } from '../components/icons/chevron-left'
import { ChevronRightIcon } from '../components/icons/chevron-right'
import { InboxIcon } from '../components/icons/inbox'
import { useApp, QC, statusOf, today, diff, tagKey } from '../store'
import { Card, Badge, PageHeader, cn } from '../ui'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
const COLS = [{ k: 'todo', c: 'var(--muted-foreground)' }, { k: 'doing', c: 'var(--warning)' }, { k: 'done', c: 'var(--success)' }]
const NEXT = { todo: 'doing', doing: 'done' }, PREV = { doing: 'todo', done: 'doing' }
function Due({ x }) { const { tr, fd } = useApp(); if (!x.due) return null
  const n = diff(x.due, today()), late = n < 0 && statusOf(x) != 'done'
  return <Badge className={late ? 'border-destructive/40 bg-destructive/10 text-destructive' : ''}>{n < 0 ? tr('overdue') : n == 0 ? tr('today') : fd(x.due)}</Badge> }
export default function Board() {
  const { S, tr, nf, ttl, setStatus } = useApp()
  const d = today()
  // the done column is today's finished work; older work is in the history, and tasks from before
  // doneAt existed still belong somewhere
  const col = k => S.tasks.filter(x => statusOf(x) == k && (k != 'done' || !x.doneAt || x.doneAt == d)).sort((a, b) => (a.due || '9') > (b.due || '9') ? 1 : -1)
  const move = (e, k) => { e.preventDefault(); const id = e.dataTransfer.getData('t'); if (id) setStatus(id, k) }
  return (<div>
    <PageHeader title={tr('board')} sub={tr('boardSub')} />
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {COLS.map(({ k, c }) => (
        <Card key={k} onDragOver={e => e.preventDefault()} onDrop={e => move(e, k)} className="relative min-h-32 overflow-hidden p-4 md:min-h-72">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="size-2.5 rounded-full" style={{ background: c }} />
            <h3 className="font-semibold tracking-tight">{tr(k)}</h3>
            {k == 'done' && <span className="text-[12px] text-muted-foreground">{tr('today')}</span>}
            <Badge className="ms-auto tabular-nums">{nf(col(k).length)}</Badge>
          </div>
          <AnimatePresence initial={false}>
            {col(k).map(x => (
              <motion.div key={x.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .94 }} className="mb-2">
                <div draggable onDragStart={e => e.dataTransfer.setData('t', x.id)} className="group/row rounded-2xl border border-transparent bg-background/30 px-3 py-2.5 transition-all hover:border-border/80 hover:bg-accent/60">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: QC[x.q] }} />
                    <span className={cn('min-w-0 flex-1 text-sm', k == 'done' && 'text-muted-foreground line-through')}>{ttl(x)}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 ps-4">
                    <span className="truncate text-[12px] text-muted-foreground">{tr('box')} · {tr(x.q)}</span>
                    {!!x.tag && <span className={cn('shrink-0 text-[12px] font-medium', k == 'done' ? 'text-muted-foreground' : 'text-primary')}>{tr(tagKey(x.tag))}</span>}
                    <Due x={x} />
                    <span className="ms-auto flex shrink-0 gap-0.5 opacity-60 transition-opacity md:opacity-0 md:group-hover/row:opacity-100">
                      {PREV[k] && <button type="button" title={tr(PREV[k])} aria-label={tr(PREV[k])} onClick={() => setStatus(x.id, PREV[k])} className="cursor-pointer rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"><ChevronRightIcon className="size-3.5" /></button>}
                      {NEXT[k] && <button type="button" title={tr(NEXT[k])} aria-label={tr(NEXT[k])} onClick={() => setStatus(x.id, NEXT[k])} className="cursor-pointer rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"><ChevronLeftIcon className="size-3.5" /></button>}
                    </span>
                  </div>
                </div>
              </motion.div>))}
          </AnimatePresence>
          {!col(k).length && <Empty className="gap-2 p-4 md:p-6"><EmptyHeader><EmptyMedia variant="icon"><InboxIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('none')}</EmptyTitle></EmptyHeader></Empty>}
        </Card>))}
    </div></div>)
}
