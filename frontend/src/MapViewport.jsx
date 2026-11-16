import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

// Dialog children can mount before showModal(), while their dimensions are zero.
export default function MapViewport() {
  const map = useMap();
  useEffect(() => {
    let frame;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (map.getContainer().clientWidth > 0)
          map.invalidateSize({ animate: false, debounceMoveend: true });
      });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(map.getContainer());
    window.addEventListener('resize', resize);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
    };
  }, [map]);
  return null;
}
