import { createRoot } from 'react-dom/client';
import { QRCodeSVG } from 'qrcode.react';
import './remote-android.css';

const pairing = 'https://pair.nod.example.invalid/#k=R7F2-9QX4-2M8B';
const messages = [
  { side: 'user', text: 'Prépare mon brief pour la réunion de 14 h.' },
  {
    side: 'assistant',
    text: 'Brief prêt : trois points, dont la hausse du tarif fournisseur et la livraison de vendredi.',
  },
  { side: 'user', text: 'Envoie-le à l’équipe.' },
  { side: 'assistant', text: 'Il me faut ton accord avant de l’envoyer.', ask: true },
];

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#111111" />
      <circle cx="16" cy="17" r="8" stroke="#ffffff" strokeWidth="3.2" />
      <circle cx="23.5" cy="8.5" r="3" fill="#ff91ac" />
    </svg>
  );
}

function Desktop() {
  return (
    <div className="ra-stage ra-desktop">
      <div className="ra-window">
        <header className="ra-titlebar">
          <Mark />
          <span>Nod</span>
          <span className="ra-title-spacer" />
          <span className="ra-controls">
            <i />
            <i />
            <i />
          </span>
        </header>
        <div className="ra-body">
          <nav className="ra-sidebar">
            {['Chat', 'Tâches', 'Paramètres', 'Applications'].map((item) => (
              <span key={item} className={item === 'Paramètres' ? 'active' : ''}>
                {item}
              </span>
            ))}
          </nav>
          <main className="ra-main">
            <h1>Paramètres</h1>
            <p className="ra-lede">
              Modèles, accès distant, applications et préférences de ce poste.
            </p>
            <section className="ra-card ra-mobile">
              <div className="ra-card-head">
                <span className="ra-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <rect x="6.5" y="2.5" width="11" height="19" rx="3" />
                    <path d="M11 18.5h2" />
                  </svg>
                </span>
                <div>
                  <h2>Accès mobile</h2>
                  <p>Utilisez Nod depuis votre téléphone, avec vos propres règles.</p>
                </div>
                <span className="ra-pill ok">
                  <i />
                  Ouvert
                </span>
              </div>
              <div className="ra-grid">
                <div className="ra-pane">
                  <h3>Tunnel</h3>
                  <code className="ra-url">https://pair.nod.example.invalid</code>
                  <div className="ra-actions">
                    <button type="button" className="ghost">
                      Copier l’adresse
                    </button>
                    <button type="button" className="ghost">
                      Reconnecter
                    </button>
                  </div>
                  <p className="ra-note">
                    Tunnel sortant chiffré : aucun port ouvert. Seuls les appareils appairés
                    entrent, et un code expire en 5 minutes.
                  </p>
                </div>
                <div className="ra-pane">
                  <h3>Appairage</h3>
                  <div className="ra-pairing">
                    <div className="ra-qr">
                      <QRCodeSVG
                        value={pairing}
                        size={132}
                        level="M"
                        bgColor="#ffffff"
                        fgColor="#111111"
                      />
                    </div>
                    <div>
                      <span className="ra-pin-label">Code PIN</span>
                      <div className="ra-pin">480 913</div>
                      <span className="ra-countdown">Expire dans 4:12</span>
                    </div>
                  </div>
                  <div className="ra-actions">
                    <button type="button" className="primary">
                      Nouveau code
                    </button>
                    <button type="button" className="ghost">
                      Retirer l’appareil
                    </button>
                  </div>
                </div>
              </div>
              <div className="ra-toggles">
                <div className="ra-toggle">
                  <div>
                    <strong>Notifications</strong>
                    <span>Alerte sur le téléphone quand Nod termine.</span>
                  </div>
                  <span className="switch on" aria-hidden="true">
                    <i />
                  </span>
                </div>
                <div className="ra-toggle">
                  <div>
                    <strong>Microphone</strong>
                    <span>Dictée et messages vocaux depuis le téléphone.</span>
                  </div>
                  <span className="switch on" aria-hidden="true">
                    <i />
                  </span>
                </div>
              </div>
              <div className="ra-devices">
                <h3>Appareils</h3>
                <div className="ra-device">
                  <span className="ra-avatar">P9</span>
                  <div>
                    <strong>Pixel 9 · Android</strong>
                    <span>Dernier accès : à l’instant</span>
                  </div>
                  <span className="ra-pill ok">
                    <i />
                    Actif
                  </span>
                </div>
              </div>
            </section>
            <p className="ra-footnote">Démonstration synthétique · données fictives</p>
          </main>
        </div>
      </div>
    </div>
  );
}

function Phone() {
  return (
    <div className="ra-stage ra-phone-stage">
      <div className="ra-phone">
        <div className="ra-status">
          <span>9:41</span>
          <span className="ra-status-right">
            <i className="ra-signal" />
            <i className="ra-wifi" />
            <i className="ra-battery" />
          </span>
        </div>
        <div className="ra-notice">
          <Mark />
          <div>
            <strong>Nod</strong>
            <span>Brief de 14 h prêt · maintenant</span>
          </div>
        </div>
        <header className="ra-phone-head">
          <Mark />
          <div>
            <strong>Nod</strong>
            <span>
              <i className="ra-dot" />
              Connecté à votre poste
            </span>
          </div>
        </header>
        <div className="ra-chat">
          {messages.map((message, index) => (
            <div key={index} className={`ra-bubble ${message.side}`}>
              <p>{message.text}</p>
              <time>{index < 2 ? '9:38' : '9:39'}</time>
              {message.ask && (
                <div className="ra-ask">
                  <span>Approuver</span>
                  <span className="muted">Plus tard</span>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="ra-composer">
          <span>Écrire à Nod…</span>
          <div className="ra-mic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function render(kind: 'desktop' | 'phone') {
  createRoot(document.getElementById('root')!).render(kind === 'phone' ? <Phone /> : <Desktop />);
}

const kind = new URLSearchParams(location.search).get('kind') === 'phone' ? 'phone' : 'desktop';
Object.assign(window, { mediaReady: true });
render(kind);
