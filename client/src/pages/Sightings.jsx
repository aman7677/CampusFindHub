import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const Sightings = () => {
  const [sightings, setSightings] = useState([]);
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchParams] = useSearchParams();
  const relatedItemId = searchParams.get('itemId') || '';
  const { user, isAuth } = useAuth();
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ location: '', seenAt: '', seenTime: '', message: '' });

  const loadSightings = async () => {
    setLoading(true);
    try {
      const response = await api.get('/insights', { params: { search, location, itemId: relatedItemId || undefined } });
      setSightings(response.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load community sightings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSightings(); }, [relatedItemId]);

  const beginEdit = (sighting) => {
    setEditing(sighting._id);
    setEditForm({ location: sighting.location, seenAt: new Date(sighting.seenAt).toISOString().split('T')[0], seenTime: sighting.seenTime || '', message: sighting.message });
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    try {
      await api.put(`/insights/${editing}`, editForm);
      setEditing(null);
      await loadSightings();
    } catch (err) { setError(err.response?.data?.message || 'Could not update sighting.'); }
  };

  const removeSighting = async (id) => {
    if (!window.confirm('Delete this sighting?')) return;
    try { await api.delete(`/insights/${id}`); setSightings((current) => current.filter((sighting) => sighting._id !== id)); }
    catch (err) { setError(err.response?.data?.message || 'Could not delete sighting.'); }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10">
      <div className="container-main max-w-5xl">
        <div className="mb-8">
          <h1 className="page-title">Community Sightings</h1>
          <p className="text-gray-500">See where campus members spotted lost or found items{relatedItemId ? ' related to this report' : ''}.</p>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); loadSightings(); }} className="bg-white rounded-2xl border border-gray-100 p-4 mb-6 flex flex-col sm:flex-row gap-3">
          <input className="input flex-1" placeholder="Search descriptions or locations" value={search} onChange={(event) => setSearch(event.target.value)} />
          <input className="input sm:max-w-xs" placeholder="Filter by location" value={location} onChange={(event) => setLocation(event.target.value)} />
          <button className="btn-primary justify-center" type="submit">Search</button>
        </form>
        {error && <div className="bg-red-50 text-red-700 border border-red-100 rounded-xl p-4 mb-5">{error}</div>}
        {loading ? <div className="text-center py-16 text-gray-500">Loading sightings...</div> : sightings.length === 0 ? (
          <div className="bg-white rounded-2xl p-16 text-center text-gray-500">No community sightings match your search.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {sightings.map((sighting) => (
              <article key={sighting._id} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <div className="flex gap-4">
                  {sighting.image?.url && <img src={sighting.image.url} alt="Sighting" className="w-24 h-24 rounded-xl object-cover flex-shrink-0" />}
                  <div className="min-w-0">
                    <Link to={`/items/${sighting.item?._id}`} className="font-bold text-blue-600 hover:underline">{sighting.item?.title || 'Campus item'}</Link>
                    <p className="text-sm text-gray-700 mt-2">{sighting.message}</p>
                    <p className="text-xs text-gray-500 mt-3">📍 {sighting.location} · {new Date(sighting.seenAt).toLocaleDateString('en-IN')}{sighting.seenTime ? ` · ${sighting.seenTime}` : ''}</p>
                    <p className="text-xs text-gray-400 mt-1">Shared by {sighting.sharedBy?.name || 'Campus member'}</p>
                    {isAuth && (sighting.sharedBy?._id === user?._id || sighting.sharedBy === user?._id || user?.role === 'admin') && (
                      <div className="flex gap-3 mt-3"><button type="button" className="text-xs text-blue-600 hover:underline" onClick={() => beginEdit(sighting)}>Edit</button><button type="button" className="text-xs text-red-600 hover:underline" onClick={() => removeSighting(sighting._id)}>Delete</button></div>
                    )}
                  </div>
                </div>
                {editing === sighting._id && (
                  <form onSubmit={saveEdit} className="mt-4 pt-4 border-t border-gray-100 space-y-3">
                    <input className="input" value={editForm.location} onChange={(event) => setEditForm({ ...editForm, location: event.target.value })} placeholder="Location" required />
                    <div className="grid grid-cols-2 gap-3"><input className="input" type="date" value={editForm.seenAt} onChange={(event) => setEditForm({ ...editForm, seenAt: event.target.value })} required /><input className="input" type="time" value={editForm.seenTime} onChange={(event) => setEditForm({ ...editForm, seenTime: event.target.value })} /></div>
                    <textarea className="input" rows={3} value={editForm.message} onChange={(event) => setEditForm({ ...editForm, message: event.target.value })} required />
                    <div className="flex gap-2"><button className="btn-primary text-sm" type="submit">Save</button><button className="btn-secondary text-sm" type="button" onClick={() => setEditing(null)}>Cancel</button></div>
                  </form>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Sightings;
