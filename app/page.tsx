import Link from 'next/link';
import {ArrowRight, Clock3, MapPin, ShieldCheck, UsersRound} from 'lucide-react';
import LandingRedirect from './landing-redirect';
import styles from './landing.module.css';

export default function Page(){
 return <div className={styles.page}>
  <LandingRedirect/>
  <div className={styles.glow} aria-hidden="true"/>
  <header className={styles.header}>
   <Link href="/" className={styles.logo} aria-label="Store Time Clock home"><span className={styles.logoMark}><Clock3 size={22} strokeWidth={2.5}/></span><span>Store<span className={styles.logoAccent}>TimeClock</span></span></Link>
   <nav aria-label="Main navigation"><Link href="#how-it-works" className={styles.navLink}>How it works</Link><Link href="/login" className={styles.navButton}>Sign in <ArrowRight size={16}/></Link></nav>
  </header>

  <main className={styles.main}>
   <section className={styles.hero} aria-labelledby="landing-title">
    <div className={styles.heroCopy}>
     <span className={styles.kicker}><span className={styles.kickerDot}/> A simpler way to track every shift</span>
     <h1 id="landing-title">Your team&apos;s time, <span>all in one place.</span></h1>
     <p>Clock in and out, keep track of hours, and give managers a clear view of every store. Built for the people who keep your business moving.</p>
     <div className={styles.actions}><Link href="/login" className={styles.primary}>Open time clock <ArrowRight size={19}/></Link><Link href="/login?request=1" className={styles.secondary}>New employee? Request access</Link></div>
     <div className={styles.heroNote}><ShieldCheck size={18}/><span>Secure sign-in for employees and managers</span></div>
    </div>
    <div className={styles.preview} aria-label="Example time clock screen">
     <div className={styles.previewTop}><span className={styles.previewBrand}><Clock3 size={17}/> Store Time Clock</span><span className={styles.previewTag}>EMPLOYEE VIEW</span></div>
     <div className={styles.previewInner}>
      <span className={styles.previewLabel}>GOOD TO SEE YOU</span>
      <h2>Ready for your shift?</h2>
      <p>Your workday starts here.</p>
      <div className={styles.clockFace}><Clock3 size={34}/><strong>Clock in</strong><span>Record the start of your shift</span></div>
      <div className={styles.previewStats}><div><span>This pay period</span><strong>Hours at a glance</strong></div><span className={styles.statArrow}><ArrowRight size={18}/></span></div>
     </div>
     <div className={styles.previewFoot}><span className={styles.footDot}/> Your shifts stay organized in one place</div>
    </div>
   </section>

   <section id="how-it-works" className={styles.features} aria-labelledby="features-title">
    <div className={styles.sectionHead}><span className={styles.kicker}>MADE FOR YOUR WORKDAY</span><h2 id="features-title">Everything your team needs to stay on time.</h2></div>
    <div className={styles.featureGrid}>
     <article className={styles.feature}><span className={styles.featureIcon}><Clock3 size={24}/></span><h3>Easy clock in and out</h3><p>Employees can record shifts from their own account and review their hours.</p></article>
     <article className={styles.feature}><span className={styles.featureIcon}><UsersRound size={24}/></span><h3>Clear manager tools</h3><p>Review shifts, manage your team, and see pay period reports for each store.</p></article>
     <article className={styles.feature}><span className={styles.featureIcon}><MapPin size={24}/></span><h3>Built for multiple stores</h3><p>Keep each location organized, with optional location checks for clock actions.</p></article>
    </div>
   </section>

   <section className={styles.bottomCta}><div><span className={styles.kicker}>READY WHEN YOU ARE</span><h2>Start your next shift here.</h2><p>Sign in to clock in or request access to your store.</p></div><Link href="/login" className={styles.primary}>Go to time clock <ArrowRight size={19}/></Link></section>
  </main>
  <footer className={styles.footer}><span>© {new Date().getFullYear()} Store Time Clock</span><Link href="/login">Employee &amp; manager sign in <ArrowRight size={15}/></Link></footer>
 </div>;
}
