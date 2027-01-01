'use client'

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DemoVideo } from './demo-video'
import styles from './home.module.css'

export function WatchDemo() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={styles.linkButton}>
          Watch the demo (54 seconds)
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl">
        <DialogTitle>FileTrace demo</DialogTitle>
        <DialogDescription className="sr-only">A 54 second walkthrough of FileTrace using made-up data.</DialogDescription>
        <DemoVideo describedBy="home-demo-note" autoPlay />
        <p id="home-demo-note" className="text-sm text-muted-foreground">
          The video uses made-up data and has no sound. Reading and generating times are shortened.
        </p>
      </DialogContent>
    </Dialog>
  )
}
