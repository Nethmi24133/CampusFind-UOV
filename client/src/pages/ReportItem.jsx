import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, useMeta } from '../api/client.js';
import { useFlash } from '../context/FlashContext.jsx';
import { shrinkPhoto } from '../utils/shrinkPhoto.js';
import NotFound from './NotFound.jsx';

const MAX_BYTES = 20 * 1024 * 1024; // before shrinking
const EMPTY = {
  title: '',
  category: '',
  color: '',
  itemDate: '',
  location: '',
  publicDescription: '',
  verificationQuestion: '',
  privateVerification: '',
};

export default function ReportItem() {
  const { type } = useParams();
  const { categories, locations } = useMeta();
  const { flash } = useFlash();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  // Switching between /report/lost and /report/found resets the form.
  useEffect(() => {
    setForm(EMPTY);
    setImage(null);
  }, [type]);

  // Local preview of the chosen photo.
  useEffect(() => {
    if (!image) return setPreview(null);
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  if (type !== 'lost' && type !== 'found') return <NotFound message="Invalid item type" />;
  const isFound = type === 'found';
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onFile(e) {
    const input = e.target;
    const file = input.files?.[0] || null;
    if (file && file.size > MAX_BYTES) {
      flash('Image is too large. Maximum size is 20 MB.', 'error');
      input.value = '';
      return setImage(null);
    }
    if (!file) return setImage(null);

    setBusy(true); // no publishing until the photo is ready
    try {
      setImage(await shrinkPhoto(file));
    } catch {
      flash('This photo could not be read. Please choose another one.', 'error');
      input.value = '';
      setImage(null);
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = new FormData();
      body.append('type', type);
      Object.entries(form).forEach(([k, v]) => {
        const foundOnly = k === 'privateVerification' || k === 'verificationQuestion';
        if (!foundOnly || isFound) body.append(k, v);
      });
      if (image) body.append('image', image);

      const res = await api.post('/api/items', body);
      flash(res.message, 'success');
      navigate('/dashboard');
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section">
      <div className="container form-container wide">
        <div className="form-card">
          <span className="eyebrow">{type.toUpperCase()} ITEM REPORT</span>
          <h1>Report a {type} item</h1>
          <p className="muted">Keep public information general. Do not reveal details that could help someone fake ownership.</p>

          <div className="privacy-notice">
            <strong>Privacy reminder</strong>
            <span>
              Upload a photo that helps recognition, but do not show readable student IDs, bank-card numbers,
              phone numbers or other sensitive information.
            </span>
          </div>

          <form onSubmit={onSubmit}>
            <div className="two-col">
              <div>
                <label>Item *</label>
                <input type="text" required maxLength={120} placeholder="Example: Black Wallet" value={form.title} onChange={set('title')} />
              </div>
              <div>
                <label>Category *</label>
                <select required value={form.category} onChange={set('category')}>
                  <option value="">Choose category</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="two-col">
              <div>
                <label>General Color</label>
                <input type="text" maxLength={60} placeholder="Example: Black" value={form.color} onChange={set('color')} />
              </div>
              <div>
                <label>{isFound ? 'Date Found' : 'Date Lost'} *</label>
                <input type="date" required value={form.itemDate} onChange={set('itemDate')} />
              </div>
            </div>

            <label>Campus Location *</label>
            <select required value={form.location} onChange={set('location')}>
              <option value="">Choose location</option>
              {locations.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>

            <label>Public Description *</label>
            <textarea
              rows="4"
              required
              maxLength={2000}
              placeholder="Only general details that help someone recognize the item."
              value={form.publicDescription}
              onChange={set('publicDescription')}
            />

            <label>Public Photo</label>
            <input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={onFile} />
            {preview && <img className="image-preview" src={preview} alt="Selected preview" />}

            {isFound && (
              <div className="private-box">
                <span className="private-tag">VERIFICATION SETUP</span>
                <label>Verification question (shown publicly) *</label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  placeholder="Example: What is inside the wallet?  /  What is on the phone's lock screen?"
                  value={form.verificationQuestion}
                  onChange={set('verificationQuestion')}
                />
                <small>
                  Ask something only the real owner can answer. Do <strong>not</strong> put the answer in the
                  question. Claimants must answer it when they claim this item.
                </small>

                <label>Correct answer / private details (admin only) *</label>
                <textarea
                  rows="5"
                  required
                  maxLength={2000}
                  placeholder="Example: two library cards, a red sticker on the back, name 'K. Perera' on the ID card."
                  value={form.privateVerification}
                  onChange={set('privateVerification')}
                />
                <small>
                  Never shown on the public page. The administrator compares it with the claimant's answer
                  and decides whether to approve the claim.
                </small>
              </div>
            )}

            <button className="btn primary full" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : `Publish ${isFound ? 'Found' : 'Lost'} Report`}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
