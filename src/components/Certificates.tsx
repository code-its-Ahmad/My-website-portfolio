import { useState, useMemo, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Tilt from 'react-parallax-tilt';
import { Award, ExternalLink, ShieldCheck, X, Search } from 'lucide-react';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { Certificate } from '../api/services';
import { EASE_OUT } from '../lib/motion';

const Certificates = () => {
  const { certificates } = usePublicPortfolio();
  const { playClick, playHover, playWhoosh } = useSound();
  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null);
  const [selectedIssuer, setSelectedIssuer] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Close modal on Escape key and prevent background body scroll
  const handleCloseModal = useCallback(() => {
    setSelectedCert(null);
  }, []);

  useEffect(() => {
    if (!selectedCert) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedCert, handleCloseModal]);

  const issuers = useMemo(() => {
    const set = new Set<string>();
    certificates.forEach((c) => {
      if (c.issuer) set.add(c.issuer);
    });
    return ['All', ...Array.from(set)];
  }, [certificates]);

  const filteredCertificates = useMemo(() => {
    return certificates.filter((c) => {
      const matchesIssuer = selectedIssuer === 'All' || c.issuer === selectedIssuer;
      const matchesSearch =
        c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.issuer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesIssuer && matchesSearch;
    });
  }, [certificates, selectedIssuer, searchQuery]);

  return (
    <section
      id="certificates"
      aria-labelledby="certificates-heading"
      className="min-h-dvh py-16 sm:py-24 px-3.5 sm:px-6 lg:px-8 relative overflow-hidden bg-gradient-to-b from-gray-50 via-gray-100 to-gray-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 transition-colors duration-300"
    >
      {/* Ambient background glows */}
      <div className="absolute top-1/4 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto w-full space-y-7 sm:space-y-10">
        {/* Section Header */}
        <div className="text-center space-y-2.5 px-2">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-600 dark:text-amber-400 backdrop-blur-md"
          >
            <Award className="w-3.5 h-3.5" />
            <span>Verified Credentials &amp; Honors</span>
          </motion.div>

          <motion.h2
            id="certificates-heading"
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1, ease: EASE_OUT }}
            className="text-2xl sm:text-4xl md:text-5xl font-extrabold bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 bg-clip-text text-transparent"
          >
            Certifications &amp; Accreditations
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2, ease: EASE_OUT }}
            className="text-xs sm:text-sm md:text-base text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed"
          >
            Formally accredited credentials from industry leaders and universities including Meta, Stanford University, Google Cloud, and AWS.
          </motion.p>
        </div>

        {/* Filter and Search Bar */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.25 }}
          className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-white/80 dark:bg-gray-900/80 backdrop-blur-2xl border border-gray-200/80 dark:border-gray-800 shadow-xl"
        >
          {/* Issuer Chips - Touch optimized scroll container */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 sm:pb-0 scrollbar-none overscroll-x-contain touch-pan-x w-full md:w-auto -mx-1 px-1">
            {issuers.map((issuer) => {
              const count =
                issuer === 'All'
                  ? certificates.length
                  : certificates.filter((c) => c.issuer === issuer).length;
              return (
                <button
                  key={issuer}
                  type="button"
                  onClick={() => {
                    playWhoosh();
                    setSelectedIssuer(issuer);
                  }}
                  onMouseEnter={playHover}
                  className={`touch-target-auto shrink-0 flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-95 min-h-[38px] ${selectedIssuer === issuer
                      ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/25 ring-1 ring-amber-400/40'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white'
                    }`}
                >
                  <span>{issuer}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${selectedIssuer === issuer
                        ? 'bg-white/25 text-white'
                        : 'bg-gray-200/80 dark:bg-gray-700/80 text-gray-500 dark:text-gray-400'
                      }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative w-full md:w-64 shrink-0">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search credentials..."
              aria-label="Search certificates"
              className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-gray-50 dark:bg-gray-800/90 border border-gray-200 dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-gray-900 dark:text-white placeholder-gray-400 transition-all min-h-[38px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-gray-700/60 flex items-center justify-center transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>

        {/* Certificates Grid with 3D Card Entrances */}
        <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 lg:gap-7 perspective-1000">
          <AnimatePresence>
            {filteredCertificates.map((cert, index) => (
              <motion.div
                layout
                key={cert.id}
                initial={{ opacity: 0, y: 30, scale: 0.9 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.5, delay: Math.min(index * 0.05, 0.25), ease: EASE_OUT }}
              >
                <Tilt
                  tiltMaxAngleX={6}
                  tiltMaxAngleY={6}
                  perspective={1000}
                  scale={1.02}
                  transitionSpeed={500}
                  tiltEnable={typeof window !== 'undefined' ? window.innerWidth > 768 : true}
                  className="h-full"
                >
                  <div
                    onClick={() => {
                      playClick();
                      setSelectedCert(cert);
                    }}
                    onMouseEnter={playHover}
                    className="relative overflow-hidden h-full p-5 sm:p-7 rounded-2xl sm:rounded-3xl bg-white/85 dark:bg-gray-900/85 backdrop-blur-xl border border-gray-200 dark:border-gray-800 hover:border-amber-500/50 shadow-xl flex flex-col justify-between space-y-4 transition-all cursor-pointer group"
                  >
                    {/* Top ambient shimmer sweep on hover */}
                    <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-amber-500 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        {cert.image ? (
                          <img
                            src={cert.image}
                            alt={cert.title}
                            className="w-12 h-12 rounded-2xl object-cover border border-amber-500/30 shadow-md shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-500/20 group-hover:scale-110 group-hover:rotate-6 transition-transform shrink-0">
                            <Award className="w-5 h-5" />
                          </div>
                        )}

                        <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/60">
                          {cert.year}
                        </span>
                      </div>

                      <div>
                        <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          {cert.issuer}
                        </div>
                        <h3 className="font-extrabold text-base sm:text-lg text-gray-900 dark:text-white mt-0.5 group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors line-clamp-1">
                          {cert.title}
                        </h3>
                      </div>

                      <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-3">
                        {cert.description}
                      </p>

                      {cert.credential_id && (
                        <div className="text-[10px] sm:text-[11px] font-mono text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/80 p-2 rounded-xl border border-gray-100 dark:border-gray-800 truncate">
                          ID: {cert.credential_id}
                        </div>
                      )}
                    </div>

                    {/* Verification footer */}
                    <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs">
                      {cert.credential_url ? (
                        <a
                          href={cert.credential_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 min-h-[32px]"
                        >
                          <span>Verify Credential</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-gray-400 font-semibold text-[11px]">Accredited Certificate</span>
                      )}

                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    </div>
                  </div>
                </Tilt>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        {filteredCertificates.length === 0 && (
          <div className="text-center py-12 px-4 space-y-3 rounded-3xl bg-white/50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800">
            <Award className="w-10 h-10 text-amber-500/40 mx-auto" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">No credentials match your search criteria.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedIssuer('All');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 rounded-xl transition-colors"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Certificate Lightbox Modal - Portal Mounted at Root with z-[100] */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedCert && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
                {/* Backdrop */}
                <motion.div
                  className="fixed inset-0 bg-black/80 backdrop-blur-md"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={handleCloseModal}
                />

                {/* Modal Dialog */}
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`${selectedCert.title} credential details`}
                  className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 p-5 sm:p-7 z-10 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.88, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.88, y: 20 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 26 }}
                >
                  {/* Top Ambient Highlight */}
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 rounded-t-3xl" />

                  {/* Prominent, accessible Close (X) button */}
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    aria-label="Close certificate modal"
                    className="absolute top-4 right-4 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white flex items-center justify-center transition-all duration-150 active:scale-90 shadow-sm border border-gray-200/60 dark:border-gray-700/60"
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  {/* Modal Header */}
                  <div className="flex items-start gap-3 border-b border-gray-100 dark:border-gray-800 pb-4 pr-12 sm:pr-14">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0 mt-0.5">
                      <Award className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                        {selectedCert.issuer} · {selectedCert.year}
                      </div>
                      <h3 className="font-black text-base sm:text-xl text-gray-900 dark:text-white mt-0.5 leading-snug">
                        {selectedCert.title}
                      </h3>
                    </div>
                  </div>

                  {/* Modal Body */}
                  <div className="space-y-3.5">
                    {selectedCert.image && (
                      <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 max-h-60 bg-gray-50 dark:bg-gray-950">
                        <img
                          src={selectedCert.image}
                          alt={selectedCert.title}
                          className="w-full h-full object-contain max-h-60"
                        />
                      </div>
                    )}
                    <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                      {selectedCert.description}
                    </p>

                    {selectedCert.credential_id && (
                      <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200/70 dark:border-gray-700/70 space-y-1">
                        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          Official Verification ID
                        </div>
                        <div className="font-mono text-xs text-gray-800 dark:text-gray-200 break-all select-all font-semibold">
                          {selectedCert.credential_id}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Actions */}
                  <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                    {selectedCert.credential_url ? (
                      <a
                        href={selectedCert.credential_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white rounded-xl text-xs font-bold shadow-md shadow-amber-500/25 transition-all active:scale-95 min-h-[40px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Official Verification</span>
                      </a>
                    ) : (
                      <div className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold py-1">
                        <ShieldCheck className="w-4 h-4" />
                        <span>Authenticated Portfolio Credential</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="px-4 py-2 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors min-h-[38px] text-center"
                    >
                      Close Window
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
};

export default Certificates;