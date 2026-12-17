import { Music2, Share2, Trash2 } from 'lucide-react';
import { PLACEHOLDER_COVER } from '../config';

function handleCoverError(event) {
  const image = event.currentTarget;
  if (!image.src.endsWith(PLACEHOLDER_COVER)) image.src = PLACEHOLDER_COVER;
}

const HistoryPanel = ({ history, currentSong, onClear, onShare }) => (
  <section className="history" aria-labelledby="history-title">
    <div className="section-head">
      <div>
        <h2 id="history-title" className="section-title">
          Historial
        </h2>
        <p className="section-subtitle">
          Las últimas canciones que han sonado en La Esparrago Rock
        </p>
      </div>

      {history.length > 0 ? (
        <button type="button" className="ghost-button" onClick={onClear}>
          <Trash2 size={16} aria-hidden="true" />
          Vaciar
        </button>
      ) : null}
    </div>

    {history.length === 0 ? (
      <div className="history-empty">
        <Music2 size={30} aria-hidden="true" />
        <p className="history-empty-title">Aún no hay historial</p>
        <p className="history-empty-text">
          En cuanto suene la primera canción aparecerá aquí.
        </p>
      </div>
    ) : (
      <ol className="history-list">
        {history.map((item, index) => {
          const isCurrent =
            currentSong !== null &&
            currentSong.artist === item.artist &&
            currentSong.title === item.title;

          return (
            <li
              key={`${item.artist}::${item.title}`}
              className={`history-item${isCurrent ? ' is-current' : ''}`}
            >
              <span className="history-index" aria-hidden="true">
                {index + 1}
              </span>
              <img
                className="history-cover"
                src={item.cover || PLACEHOLDER_COVER}
                alt=""
                width="52"
                height="52"
                loading="lazy"
                onError={handleCoverError}
              />
              <div className="history-text">
                <p className="history-title">{item.title}</p>
                <p className="history-artist">{item.artist}</p>
              </div>
              {isCurrent ? <span className="history-now">Ahora</span> : null}
              <button
                type="button"
                className="icon-button icon-button-small"
                onClick={() => onShare(item)}
                aria-label={`Compartir ${item.title}`}
                title="Compartir canción"
              >
                <Share2 size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
    )}
  </section>
);

export default HistoryPanel;
