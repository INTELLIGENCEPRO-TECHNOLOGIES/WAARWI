import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { IconChevronLeft, IconChevronRight, IconPlayerPause, IconPlayerPlay } from '@tabler/icons-react';
import type { ShopCoverSlide, ShopPresentation } from '../../lib/shopPresentation';
import './shop-cover-carousel.css';

type CarouselSlide = Omit<ShopCoverSlide, 'imageUrl'> & { imageUrl?: string };

type Props = {
  slides: CarouselSlide[];
  shopName: string;
  height?: ShopPresentation['coverHeight'];
  autoplay?: boolean;
  motion?: boolean;
  initialIndex?: number;
  onBrowse?: (categoryId?: string) => void;
};

const ROTATION_DELAY = 6500;

export function ShopCoverCarousel({ slides, shopName, height, autoplay, motion = true, initialIndex, onBrowse }: Props) {
  const [position, setPosition] = useState(initialIndex ?? 0);
  const [moved, setMoved] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(() => !document.hidden);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const touchStart = useRef<{ id: number; x: number; y: number } | null>(null);

  const count = slides.length;
  const activeIndex = Math.max(0, Math.min(position, count - 1));
  const current = slides[activeIndex];
  const canRotate = Boolean(autoplay && motion && !reduceMotion && count > 1);
  const rotating = canRotate && visible && !userPaused && !hovered && !focused;

  useEffect(() => {
    if (initialIndex !== undefined) setPosition(initialIndex);
  }, [initialIndex]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotion = () => setReduceMotion(preference.matches);
    const handleVisibility = () => setVisible(!document.hidden);
    preference.addEventListener('change', handleMotion);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      preference.removeEventListener('change', handleMotion);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => {
      setPosition((activeIndex + 1) % count);
      setMoved(true);
    }, ROTATION_DELAY);
    return () => window.clearTimeout(timer);
  }, [activeIndex, count, rotating]);

  function selectSlide(index: number) {
    setPosition((index + count) % count);
    setMoved(true);
    if (canRotate) setUserPaused(true);
  }

  function handleKeyboard(event: KeyboardEvent<HTMLElement>) {
    if (count < 2 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    selectSlide(activeIndex + (event.key === 'ArrowLeft' ? -1 : 1));
  }

  function handleBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  }

  function handleTouchStart(event: PointerEvent<HTMLDivElement>) {
    if (count < 2 || event.pointerType !== 'touch' || !event.isPrimary ||
      (event.target as Element).closest('button, a')) return;
    touchStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleTouchEnd(event: PointerEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > 1.25 * Math.abs(dy)) {
      selectSlide(activeIndex + (dx > 0 ? -1 : 1));
    }
  }

  if (!current) return null;

  return (
    <section className="shop-cover-carousel"
      aria-label="Couverture de la boutique"
      aria-roledescription={count > 1 ? 'carrousel' : undefined}
      data-cover-height={height}
      data-motion={motion && !reduceMotion && moved}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setHovered(false); }}>
      <div className="shop-cover-carousel-stage" data-has-photos={slides.some(slide => !!slide.imageUrl)}
        onPointerDown={handleTouchStart}
        onPointerUp={handleTouchEnd}
        onPointerCancel={() => { touchStart.current = null; }}>
        {current.imageUrl && (
          <img key={`${activeIndex}-${current.imageUrl}`} className="shop-cover-carousel-image"
            src={current.imageUrl} alt={current.alt || ''} width={1440} height={600}
            loading="eager" decoding="async" draggable={false}
            {...(activeIndex === 0 ? { fetchpriority: 'high' } : {})}
            style={{ objectPosition: `${current.focusX ?? 50}% ${current.focusY ?? 50}%` }} />
        )}
        {!current.title && <h1 className="sr-only">{shopName}</h1>}
        {slides.map((slide, index) => {
          if (!slide.title && !slide.subtitle && !slide.ctaLabel) return null;
          const selected = index === activeIndex;
          return (
            <div key={index} className="shop-cover-carousel-caption"
              data-covered={Boolean(slide.imageUrl)} data-selected={selected} aria-hidden={!selected}>
              {slide.title && (selected
                ? <h1 className="shop-cover-carousel-title">{slide.title}</h1>
                : <div className="shop-cover-carousel-title">{slide.title}</div>)}
              {slide.subtitle && <p>{slide.subtitle}</p>}
              {slide.ctaLabel && (selected
                ? (onBrowse
                  ? <button type="button" className="shop-presentation-primary" onClick={() => onBrowse(slide.categoryId)}>{slide.ctaLabel}</button>
                  : <a href="#catalogue" className="shop-presentation-primary">{slide.ctaLabel}</a>)
                : <span className="shop-presentation-primary">{slide.ctaLabel}</span>)}
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div className="shop-cover-carousel-controls" onKeyDown={handleKeyboard}>
          <p className="sr-only" aria-live={rotating ? 'off' : 'polite'} aria-atomic="true">
            Diapositive {activeIndex + 1} sur {count}
          </p>
          <div className="shop-cover-carousel-navigation">
            {canRotate && (
              <button type="button" aria-label={userPaused ? 'Reprendre le défilement automatique' : 'Mettre en pause le défilement automatique'} onClick={() => setUserPaused(paused => !paused)}>
                {userPaused ? <IconPlayerPlay size={20} aria-hidden="true" /> : <IconPlayerPause size={20} aria-hidden="true" />}
              </button>
            )}
            <button type="button" aria-label="Diapositive précédente" onClick={() => selectSlide(activeIndex - 1)}>
              <IconChevronLeft size={22} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Diapositive suivante" onClick={() => selectSlide(activeIndex + 1)}>
              <IconChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
          <div className="shop-cover-carousel-pagination" role="group" aria-label="Choisir une diapositive">
            {slides.map((slide, index) => (
              <button key={index} type="button"
                aria-label={`Diapositive ${index + 1} sur ${count}${slide.title ? ` · ${slide.title}` : ''}`}
                aria-current={index === activeIndex ? 'true' : undefined}
                onClick={() => selectSlide(index)}>
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
