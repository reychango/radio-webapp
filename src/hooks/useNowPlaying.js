import { useCallback, useEffect, useRef, useState } from 'react';
import {
  COVER_URL,
  HISTORY_LIMIT,
  METADATA_URL,
  PLACEHOLDER_COVER,
  POLL_INTERVAL_MS,
} from '../config';
import { readHistory, writeHistory } from '../lib/storage';

const UNKNOWN_ARTIST = 'Unknown Artist';
const REQUEST_TIMEOUT_MS = 9000;

// Caché en memoria de carátulas: al volver a sonar un tema no se repite la búsqueda.
const coverCache = new Map();

/**
 * Sonda los metadatos de la emisora cada 5 s (como RadioViewModel en Android) y
 * resuelve la carátula del tema actual. No solapa peticiones: cada ciclo espera al
 * anterior, y un fallo puntual deja intacto lo último mostrado.
 */
export function useNowPlaying() {
  const [song, setSong] = useState(null);
  const [coverUrl, setCoverUrl] = useState(PLACEHOLDER_COVER);
  const [history, setHistory] = useState(() => readHistory());

  const songRef = useRef(null);
  const historyRef = useRef(history);
  const coverRequestRef = useRef(0);
  const coverAbortRef = useRef(null);

  const updateHistoryCover = useCallback((artist, title, cover) => {
    const current = historyRef.current;
    const index = current.findIndex((item) => item.artist === artist && item.title === title);
    if (index === -1) return;
    if (current[index].cover === cover) return;
    const next = current.map((item, position) =>
      position === index ? { ...item, cover } : item,
    );
    historyRef.current = next;
    writeHistory(next);
    setHistory(next);
  }, []);

  /**
   * Anula cualquier petición de carátula en curso: incrementa el identificador de
   * petición (para que su respuesta, si llega tarde, se descarte) y aborta el fetch.
   */
  const invalidateCoverRequest = useCallback(() => {
    coverRequestRef.current += 1;
    const controller = coverAbortRef.current;
    coverAbortRef.current = null;
    if (controller) controller.abort();
  }, []);

  const loadCover = useCallback(
    (target) => {
      // Al cambiar de tema la petición anterior deja de ser válida, aunque la nueva
      // carátula esté en caché y no se llegue a pedir nada por red.
      invalidateCoverRequest();

      const cacheKey = `${target.artist}::${target.title}`;
      const cached = coverCache.get(cacheKey);
      if (cached) {
        setCoverUrl(cached);
        updateHistoryCover(target.artist, target.title, cached);
        return;
      }

      const requestId = coverRequestRef.current;
      const controller = new AbortController();
      coverAbortRef.current = controller;

      setCoverUrl(PLACEHOLDER_COVER);

      const params = new URLSearchParams({
        artist: target.artist,
        title: target.title,
      });
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      fetch(`${COVER_URL}?${params.toString()}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (coverRequestRef.current !== requestId) return;
          const found =
            data && typeof data.coverUrl === 'string' && data.coverUrl ? data.coverUrl : '';
          if (!found) return;
          coverCache.set(cacheKey, found);
          setCoverUrl(found);
          updateHistoryCover(target.artist, target.title, found);
        })
        .catch(() => {
          // Sin carátula se queda el logo de la emisora.
        })
        .finally(() => {
          clearTimeout(timeout);
          if (coverAbortRef.current === controller) coverAbortRef.current = null;
        });
    },
    [invalidateCoverRequest, updateHistoryCover],
  );

  /**
   * Sin canción en emisión: se vuelve al estado de espera de la UI. El historial se
   * conserva y la carátula vuelve al logo de la emisora.
   */
  const resetCurrent = useCallback(() => {
    if (songRef.current === null) return;
    songRef.current = null;
    setSong(null);
    invalidateCoverRequest();
    setCoverUrl(PLACEHOLDER_COVER);
  }, [invalidateCoverRequest]);

  const applySong = useCallback(
    (data) => {
      if (!data || typeof data !== 'object') return;
      // Respuesta válida sin canción: la emisora no está emitiendo metadatos.
      // Se distingue del fallo de red, que se ignora para conservar lo mostrado.
      if (data.hasSong === false) {
        resetCurrent();
        return;
      }
      if (data.hasSong !== true) return;
      if (typeof data.title !== 'string' || data.title.trim() === '') return;

      const artist =
        typeof data.artist === 'string' && data.artist.trim() !== ''
          ? data.artist.trim()
          : UNKNOWN_ARTIST;
      const title = data.title.trim();
      const current = songRef.current;
      if (current && current.artist === artist && current.title === title) return;

      const next = { artist, title, raw: typeof data.raw === 'string' ? data.raw : '' };
      songRef.current = next;
      setSong(next);

      const previous = historyRef.current;
      const alreadyThere = previous.some(
        (item) => item.artist === artist && item.title === title,
      );
      if (!alreadyThere) {
        const updated = [{ artist, title, cover: '' }, ...previous].slice(0, HISTORY_LIMIT);
        historyRef.current = updated;
        writeHistory(updated);
        setHistory(updated);
      }

      loadCover(next);
    },
    [loadCover, resetCurrent],
  );

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    let controller = null;

    const poll = async () => {
      controller = new AbortController();
      const currentController = controller;
      const timeout = setTimeout(() => currentController.abort(), REQUEST_TIMEOUT_MS);

      try {
        const response = await fetch(`${METADATA_URL}?t=${Date.now()}`, {
          signal: currentController.signal,
          cache: 'no-store',
        });
        if (response.ok) {
          const data = await response.json();
          if (!cancelled) applySong(data);
        }
      } catch {
        // Fallo de red o timeout: se conserva lo mostrado y se reintenta al siguiente ciclo.
      } finally {
        clearTimeout(timeout);
        if (controller === currentController) controller = null;
        if (!cancelled) timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (controller) controller.abort();
    };
  }, [applySong]);

  useEffect(
    () => () => {
      if (coverAbortRef.current) coverAbortRef.current.abort();
    },
    [],
  );

  const clearHistory = useCallback(() => {
    historyRef.current = [];
    writeHistory([]);
    setHistory([]);
  }, []);

  return { song, coverUrl, history, clearHistory };
}
