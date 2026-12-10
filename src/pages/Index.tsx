import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navigation from '../components/Navigation';
import Hero from '../components/Hero';
import LazySection from '../components/common/LazySection';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { analyticsAPI } from '../api/services';
import { restoreHashTarget } from '../lib/scrollTo';

const About = lazy(() => import('../components/About'));
const Projects = lazy(() => import('../components/Projects'));
const Skills = lazy(() => import('../components/Skills'));
const Experience = lazy(() => import('../components/Experience'));
const Services = lazy(() => import('../components/Services'));
const Certificates = lazy(() => import('../components/Certificates'));
const Testimonials = lazy(() => import('../components/Testimonials'));
const Contact = lazy(() => import('../components/Contact'));
const Footer = lazy(() => import('../components/Footer'));

const ChatBot = lazy(() => import('../components/ChatBot'));
const CommandPalette = lazy(() => import('../components/common/CommandPalette'));
const CyberTerminal = lazy(() => import('../components/common/CyberTerminal'));
const ParticleCanvas = lazy(() => import('../components/common/ParticleCanvas'));

const Index = () => {
  const { enableParticles } = useDeviceCapabilities();
  const { siteSettings, isConfigured, errorKind } = usePublicPortfolio();

  const [isCommandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isTerminalOpen, setTerminalOpen] = useState(false);

  const openTerminal = useCallback(() => setTerminalOpen(true), []);
  const closeTerminal = useCallback(() => setTerminalOpen(false), []);
  const openCommandPalette = useCallback(() => setCommandPaletteOpen(true), []);
  const closeCommandPalette = useCallback(() => setCommandPaletteOpen(false), []);

  useEffect(() => {
    void analyticsAPI.track('pageview');
  }, []);

  useEffect(() => restoreHashTarget(), []);

  useEffect(() => {
    const handleOpenPalette = () => setCommandPaletteOpen(true);
    const handleOpenTerminal = () => setTerminalOpen(true);

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault();
        setCommandPaletteOpen((open) => !open);
        return;
      }

      if ((event.ctrlKey && event.key === '\\') || (event.altKey && key === 't')) {
        event.preventDefault();
        setTerminalOpen((open) => !open);
      }
    };

    window.addEventListener('open-command-palette', handleOpenPalette);
    window.addEventListener('open-cyber-terminal', handleOpenTerminal);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('open-command-palette', handleOpenPalette);
      window.removeEventListener('open-cyber-terminal', handleOpenTerminal);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const visible = siteSettings?.visible_sections ?? {
    hero: true,
    about: true,
    projects: true,
    skills: true,
    experience: true,
    services: true,
    certificates: true,
    testimonials: true,
    contact: true,
  };

  const chatbotEnabled = siteSettings?.chatbot_config?.enabled !== false;

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-gray-50 text-gray-900 transition-colors duration-300 selection:bg-cyan-500 selection:text-black dark:bg-gray-950 dark:text-white">
      {enableParticles && (
        <Suspense fallback={null}>
          <ParticleCanvas />
        </Suspense>
      )}

      {isCommandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette isOpen onClose={closeCommandPalette} />
        </Suspense>
      )}

      {isTerminalOpen && (
        <Suspense fallback={null}>
          <CyberTerminal isOpen onClose={closeTerminal} />
        </Suspense>
      )}

      <Navigation onOpenCommandPalette={openCommandPalette} onOpenTerminal={openTerminal} />

      {(!isConfigured || errorKind === 'schema_missing') && (
        <div className="relative z-20 mx-auto max-w-5xl px-4 pt-20 -mb-12">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md">
            <span>
              {!isConfigured
                ? 'Supabase environment variables are not configured.'
                : 'Supabase portfolio schema is not initialized yet. Apply migrations and import or publish your content in Admin.'}
            </span>
            <Link
              to="/admin"
              className="font-bold underline hover:text-amber-600 dark:hover:text-amber-100"
            >
              Open Admin Console
            </Link>
          </div>
        </div>
      )}

      <main className="relative z-10">
        {visible.hero !== false && <Hero />}

        {visible.about !== false && (
          <LazySection minHeight="100dvh" skeletonVariant="default" sectionId="about">
            <About />
          </LazySection>
        )}

        {visible.projects !== false && (
          <LazySection minHeight="100dvh" skeletonVariant="cards" sectionId="projects">
            <Projects />
          </LazySection>
        )}

        {visible.skills !== false && (
          <LazySection minHeight="100dvh" skeletonVariant="cards" sectionId="skills">
            <Skills />
          </LazySection>
        )}

        {visible.experience !== false && (
          <LazySection minHeight="80vh" skeletonVariant="timeline" sectionId="experience">
            <Experience />
          </LazySection>
        )}

        {visible.services !== false && (
          <LazySection minHeight="90vh" skeletonVariant="cards" sectionId="services">
            <Services />
          </LazySection>
        )}

        {visible.certificates !== false && (
          <LazySection minHeight="80vh" skeletonVariant="cards" sectionId="certificates">
            <Certificates />
          </LazySection>
        )}

        {visible.testimonials !== false && (
          <LazySection minHeight="80vh" skeletonVariant="cards" sectionId="testimonials">
            <Testimonials />
          </LazySection>
        )}

        {visible.contact !== false && (
          <LazySection minHeight="90vh" skeletonVariant="default" sectionId="contact">
            <Contact />
          </LazySection>
        )}
      </main>

      <LazySection minHeight="40vh" rootMargin="400px 0px" skeletonVariant="default">
        <Footer onOpenTerminal={openTerminal} />
      </LazySection>

      {chatbotEnabled && (
        <Suspense fallback={null}>
          <ChatBot />
        </Suspense>
      )}
    </div>
  );
};

export default Index;
