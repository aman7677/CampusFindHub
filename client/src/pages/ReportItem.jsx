// src/pages/ReportItem.jsx
// Protected page for reporting a lost or found item

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const CATEGORIES = ['Electronics', 'Books', 'ID Card', 'Keys', 'Bag', 'Clothing', 'Accessories', 'Personal Belongings', 'Education', 'Other'];

const ReportItem = () => {
  const navigate = useNavigate();
  const { isAuth } = useAuth();

  // Form state
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'Other',
    type: new URLSearchParams(window.location.search).get('type') === 'found' ? 'found' : 'lost',
    location: '',
    date: new Date().toISOString().split('T')[0], // Today's date as default
    image: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [selectedImages, setSelectedImages] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [suggestedCategory, setSuggestedCategory] = useState('');
  const [suggestingCategory, setSuggestingCategory] = useState(false);

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || []);
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const invalid = files.find((file) => !allowedTypes.includes(file.type));
    const tooLarge = files.find((file) => file.size > 5 * 1024 * 1024);
    if (invalid) return setError('Only JPG, JPEG, PNG, and WEBP images are allowed.');
    if (tooLarge) return setError('Each image must be 5 MB or smaller.');
    if (files.length > 5) return setError('You can upload up to 5 images.');
    setSelectedImages(files);
    setError('');
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const suggestItemCategory = async () => {
    if (!formData.title.trim()) return setError('Enter an item title before asking AI to suggest a category.');
    setSuggestingCategory(true);
    try {
      const response = await api.post('/ai/categorize', { title: formData.title, description: formData.description });
      setSuggestedCategory(response.data.category);
    } catch (err) {
      setError(err.response?.data?.message || 'AI category suggestion is unavailable.');
    } finally { setSuggestingCategory(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setUploadProgress(0);

    try {
      const payload = new FormData();
      Object.entries(formData).forEach(([key, value]) => {
        if (key !== 'image') payload.append(key, value);
      });
      selectedImages.forEach((file) => payload.append('images', file));

      const response = await api.post('/items', payload, {
        onUploadProgress: (event) => {
          if (event.total) setUploadProgress(Math.round((event.loaded * 100) / event.total));
        },
      });
      console.log(`✅ Item reported: "${response.data.title}"`);

      setSuccess(true);

      // Redirect to item detail page after short delay
      setTimeout(() => {
        navigate(`/items/${response.data._id}`);
      }, 1500);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to report item.';
      setError(msg);
      console.error('❌ Report item error:', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10">
      <div className="container-main max-w-2xl">
        {/* ─── Page Header ────────────────────────────────────────────────── */}
        <div className="mb-8">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 mb-4 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
          <h1 className="page-title">Report an Item</h1>
          <p className="text-gray-500">Fill in the details about the item you lost or found on campus.</p>
        </div>

        {/* ─── Success State ───────────────────────────────────────────────── */}
        {success && (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-6 mb-6 flex items-center gap-4 animate-scaleIn">
            <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <p className="font-bold text-green-800">Item reported successfully!</p>
              <p className="text-green-600 text-sm">Redirecting to item page...</p>
            </div>
          </div>
        )}

        {/* ─── Form Card ──────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-8">
          {/* Error alert */}
          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-700 text-sm px-4 py-3 rounded-xl mb-6">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" id="report-item-form">
            {/* Type Toggle — Lost or Found */}
            <div>
              <label className="label">Item Type *</label>
              <div className="flex gap-3">
                {[
                  { value: 'lost', label: '🔴 I Lost This', desc: 'You are looking for this item' },
                  { value: 'found', label: '🟢 I Found This', desc: 'You found this and want to return it' },
                ].map(({ value, label, desc }) => (
                  <button
                    key={value}
                    type="button"
                    id={`type-${value}`}
                    onClick={() => setFormData({ ...formData, type: value })}
                    className={`flex-1 py-3 px-4 rounded-xl border-2 text-left transition-all duration-200 ${
                      formData.type === value
                        ? value === 'lost'
                          ? 'border-red-500 bg-red-50 text-red-700'
                          : 'border-green-500 bg-green-50 text-green-700'
                        : 'border-gray-200 hover:border-gray-300 text-gray-600'
                    }`}
                  >
                    <div className="font-semibold text-sm">{label}</div>
                    <div className="text-xs mt-0.5 opacity-70">{desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <div>
              <label htmlFor="item-title" className="label">Item Title *</label>
              <input
                id="item-title"
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="e.g. Black Dell Laptop, Blue Backpack..."
                className="input"
                required
              />
            </div>

            {/* Category */}
            <div>
              <label htmlFor="item-category" className="label">Category</label>
              <select
                id="item-category"
                name="category"
                value={formData.category}
                onChange={handleChange}
                className="input"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Description */}
            <div>
              <label htmlFor="item-description" className="label">Description</label>
              <textarea
                id="item-description"
                name="description"
                rows={3}
                value={formData.description}
                onChange={handleChange}
                placeholder="Describe the item — color, brand, distinguishing features..."
                className="input resize-none"
              />
              <button type="button" onClick={suggestItemCategory} disabled={suggestingCategory} className="mt-2 text-sm text-blue-600 hover:underline disabled:opacity-50">
                {suggestingCategory ? 'Suggesting category...' : '✨ Suggest category with AI'}
              </button>
              {suggestedCategory && <span className="ml-3 text-xs text-green-700 bg-green-50 px-2 py-1 rounded-full">Suggested: {suggestedCategory} <button type="button" className="font-semibold underline ml-1" onClick={() => { setFormData({ ...formData, category: suggestedCategory }); setSuggestedCategory(''); }}>Apply</button></span>}
            </div>

            {/* Location */}
            <div>
              <label htmlFor="item-location" className="label">Location *</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none">
                  <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
                <input
                  id="item-location"
                  type="text"
                  name="location"
                  value={formData.location}
                  onChange={handleChange}
                  placeholder="e.g. Library 2nd Floor, Cafeteria, Block B Room 205..."
                  className="input pl-10"
                  required
                />
              </div>
            </div>

            {/* Date */}
            <div>
              <label htmlFor="item-date" className="label">Date Lost/Found *</label>
              <input
                id="item-date"
                type="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                className="input"
                max={new Date().toISOString().split('T')[0]}
              />
            </div>

            {/* Images */}
            <div>
              <label htmlFor="item-images" className="label">
                Item Images <span className="text-gray-400 font-normal">(optional, up to 5)</span>
              </label>
              <input
                id="item-images"
                type="file"
                name="images"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                multiple
                onChange={handleImageChange}
                className="input"
              />
              <p className="text-xs text-gray-400 mt-1.5">JPG, PNG, or WEBP. Maximum 5 MB per image.</p>
              {selectedImages.length > 0 && (
                <div className="grid grid-cols-3 gap-3 mt-3">
                  {selectedImages.map((file) => (
                    <img key={`${file.name}-${file.lastModified}`} src={URL.createObjectURL(file)} alt={file.name} className="h-24 w-full rounded-lg object-cover" />
                  ))}
                </div>
              )}
              {loading && selectedImages.length > 0 && (
                <div className="mt-3" aria-live="polite">
                  <div className="flex justify-between text-xs text-gray-500 mb-1"><span>Uploading images...</span><span>{uploadProgress}%</span></div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadProgress}%` }} /></div>
                </div>
              )}
            </div>

            {/* Submit Button */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="btn-secondary flex-1 justify-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                id="submit-report"
                disabled={loading || success}
                className="btn-primary flex-1 justify-center"
              >
                {loading ? (
                  <>
                    <div className="spinner w-5 h-5"></div>
                    Submitting...
                  </>
                ) : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Report Item
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ReportItem;
