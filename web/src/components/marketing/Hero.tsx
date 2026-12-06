import { useState } from 'react'
import { useNavigate } from 'react-router'
import { motion } from 'motion/react'
import { Mail, Check } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/Button'
import { BrowserFrame, MenuBar } from '@/product/frame'
import { ProductVideo } from './ProductVideo'
import { Container, Stage } from './primitives'
import { GoogleIcon } from '@/components/ui/GoogleIcon'
import { BrandIcon, brands } from '@/components/ui/BrandIcon'
import { useAuth } from '@/lib/auth/AuthProvider'
import { byId } from '@/data/demo'

/* Inline widgets inside the headline, as on Cal.com. */
function VideoChip() {
  return (
    <span className="relative mx-1 inline-flex h-[0.78em] w-[1.3em] translate-y-[0.06em] overflow-hidden rounded-[0.16em] align-baseline shadow-card ring-1 ring-black/5 sm:w-[1.5em]">
      <video className="absolute inset-0 size-full object-cover" src="/media/people-chip.mp4" poster="/media/people-poster.jpg" autoPlay muted loop playsInline preload="metadata" aria-hidden />
    </span>
  )
}

function SharedChip() {
  return (
    <span className="mx-1 hidden translate-y-[-0.1em] flex-col gap-1 rounded-xl bg-surface p-1.5 align-middle font-sans tracking-normal shadow-soft ring-1 ring-black/5 sm:inline-flex">
      <span className="flex items-center gap-1.5 px-1 text-[13px] font-semibold leading-none text-ink">
        In common <span className="rounded bg-surface-2 px-1 py-0.5 font-medium text-ink-muted">rare</span>
      </span>
      <span className="flex items-center gap-1 rounded-lg bg-canvas px-2 py-1.5 text-[14px] font-medium leading-none text-ink ring-1 ring-black/5">
        <Check className="size-3.5 text-verified" strokeWidth={3} /> NIT Trichy
      </span>
    </span>
  )
}

function ReplyChip() {
  return (
    <span className="mx-1 inline-flex h-[0.78em] translate-y-[0.06em] items-center gap-[0.1em] rounded-[0.16em] bg-surface pl-[0.1em] pr-[0.14em] align-baseline font-sans tracking-normal shadow-soft ring-1 ring-black/5">
      <img src={byId.f1.photo} alt="" aria-hidden className="size-[0.54em] rounded-full object-cover ring-2 ring-white" />
      <span className="flex flex-col items-start leading-none">
        <span className="text-[10px] font-semibold text-ink sm:text-[14px]">Replied</span>
        <span className="mt-0.5 flex items-center gap-1 text-[9px] font-medium text-ink-muted sm:text-[12px]">
          <span className="size-1.5 rounded-full bg-live" /> 2h ago
        </span>
      </span>
    </span>
  )
}

function HeroMedia() {
  return (
    <Stage image="office" className="rounded-[20px] sm:rounded-[24px]">
      <MenuBar status="Priya replied" />
      <div className="px-3 pb-8 pt-6 sm:px-10 sm:pb-14 sm:pt-12 lg:px-20">
        <BrowserFrame url="app.standout.in">
          <ProductVideo name="tour" label="Standout reading a CV, ranking founders, showing sources and tracking a reply" />
        </BrowserFrame>
      </div>
    </Stage>
  )
}

export function Hero() {
  const { session, signInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [openingGoogle, setOpeningGoogle] = useState(false)
  const [signInError, setSignInError] = useState('')

  async function startGoogle() {
    if (session?.user.email_confirmed_at) {
      navigate('/app')
      return
    }
    setSignInError('')
    setOpeningGoogle(true)
    const result = await signInWithGoogle('/app')
    if (!result.ok) {
      setOpeningGoogle(false)
      setSignInError(result.message)
    }
  }

  return (
    <Container lazy={false} className="pt-[132px] sm:pt-[170px]">
      <div className="flex flex-col items-center text-center">
        <motion.a
          href="#features"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex h-8 items-center gap-2 rounded-lg border border-line-strong bg-canvas pl-1 pr-2.5 text-[13px] font-medium shadow-soft"
        >
          <span className="rounded-md bg-surface px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-ink-muted">NEW</span>
          Tailored CVs for every startup
        </motion.a>

        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="display mt-7 text-[46px] leading-[1.06] tracking-[-0.012em] sm:text-[66px] lg:text-[80px]"
        >
          <span className="block">
            Where <VideoChip /> students <SharedChip />
          </span>
          <span className="block">
            meet <ReplyChip /> the founders who reply
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="mt-6 max-w-[620px] text-[19px] leading-normal text-ink-muted sm:text-[21px]"
        >
          Cold emails to Indian startup founders, with a source for every personal line.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.22 }}
          className="mt-9 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row"
        >
          <Button size="xl" className="w-full sm:w-[300px]" disabled={openingGoogle} onClick={startGoogle}>
            <span className="grid size-6 place-items-center rounded-full bg-white">
              <GoogleIcon />
            </span>
            {openingGoogle ? 'Opening Google…' : 'Sign up with Google'}
          </Button>
          <ButtonLink to="/signup" variant="secondary" size="xl" className="w-full sm:w-[300px]">
            <Mail className="size-5" /> Sign up with email
          </ButtonLink>
        </motion.div>
        {signInError && <p role="alert" className="mt-3 text-sm text-invalid">{signInError}</p>}
        <p className="mt-4 text-[13px] text-ink-muted">
          <span className="font-medium text-ink">Free for students.</span> No credit card. Nothing reaches a founder without your click.
        </p>
        <div className="mt-6 flex items-center justify-center gap-4 text-ink/55" aria-label="Runs on open models: Gemma, Qwen, Llama, Ollama">
          {(['gemma', 'qwen', 'llama', 'ollama', 'huggingface'] as const).map((k) => (
            <span key={k} title={brands[k].label}>
              <BrandIcon name={k} mono className="size-[18px]" />
            </span>
          ))}
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="mt-16 sm:mt-24"
      >
        <HeroMedia />
      </motion.div>
    </Container>
  )
}
