import { useEffect, useState } from 'react'
import { Swap, shown, swapContent, vt } from '../components/swap'
import { useApp } from '../store'
import { PageHeader, Tabs, TabsList, TabsTrigger } from '../ui'
import HistTasks from './history/Tasks'
import HistPlan from './history/Plan'
import HistFocus from './history/Focus'
import HistRead from './history/Read'
import HistGoals from './history/Goals'
import HistWeek from './history/Week'
const TABS = [['tasks', 'histTasks', 'histTasksSub'], ['plan', 'histPlan', 'histPlanSub'], ['focus', 'histFocus', 'histFocusSub'], ['read', 'histRead', 'histReadSub'], ['goals', 'histGoals', 'histGoalsSub']]
const VIEWS = { tasks: HistTasks, plan: HistPlan, focus: HistFocus, read: HistRead, goals: HistGoals }
export default function History({ tab: given, onTab, focus, clearFocus }) {
  const { tr } = useApp(), [own, setOwn] = useState('tasks')
  const tab = VIEWS[given] ? given : own, set = v => swapContent(() => { setOwn(v); onTab?.(v) }, 'tab', 'history:' + v)
  useEffect(() => { shown('tab', 'history:' + tab) }, [tab])
  const active = TABS.find(t => t[0] == tab) || TABS[0], View = VIEWS[tab]
  return (<div>
    <PageHeader title={tr('history')} sub={tr(active[2] || 'histSub')} />
    <Tabs value={tab} onValueChange={set}><TabsList className="mb-4 grid w-full grid-cols-5 sm:inline-flex sm:w-auto">
      {TABS.map(([k, label]) => <TabsTrigger key={k} value={k} className="justify-center px-2 text-[0.75rem] sm:flex-none sm:px-3 sm:text-[0.8125rem]">{tr(label)}</TabsTrigger>)}
    </TabsList></Tabs>
    <HistWeek />
    <Swap key={tab} still={vt()} data-tab-panel><View k={tab} focus={focus} clearFocus={clearFocus} /></Swap>
  </div>)
}
