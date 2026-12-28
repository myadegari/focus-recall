import Flashcards from '../../flashcards/ui'
import { useApp } from '../../store'
import MemoryPanel from './MemoryPanel'

export default function Review(props) {
  const { tr } = useApp()
  return (
    <div>
      <MemoryPanel />
      <Flashcards {...props} heading={tr('review')} sub={tr('reviewPageSub')} />
    </div>
  )
}
