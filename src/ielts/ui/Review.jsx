import Flashcards from '../../flashcards/ui'
import { useApp } from '../../store'

export default function Review(props) {
  const { tr } = useApp()
  return <Flashcards {...props} heading={tr('review')} sub={tr('reviewPageSub')} />
}
