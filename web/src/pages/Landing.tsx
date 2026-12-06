import { Navbar } from '@/components/marketing/Navbar'
import { Hero } from '@/components/marketing/Hero'
import { Footer } from '@/components/marketing/Footer'
import { Agents, Assistant, Faq, Features, FinalCta, Founders, HowItWorks, Numbers, SourcesHub, SourcesStrip } from '@/components/marketing/Sections'
import { AskWidget } from '@/components/chat/AskWidget'

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-clip">
      <Navbar />
      <main>
        <Hero />
        <SourcesStrip />
        <HowItWorks />
        <Assistant />
        <Features />
        <SourcesHub />
        <Agents />
        <Founders />
        <Numbers />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
      <AskWidget />
    </div>
  )
}
