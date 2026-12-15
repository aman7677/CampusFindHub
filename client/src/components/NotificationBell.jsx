import React, { useEffect, useRef, useState } from 'react';
import api from '../api/axios';

const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const load = async () => {
    try { const response = await api.get('/notifications'); setNotifications(response.data); } catch { /* dashboard remains usable */ }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { const close = (event) => { if (ref.current && !ref.current.contains(event.target)) setOpen(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);

  const unread = notifications.filter((notification) => !notification.readAt).length;
  const markAllRead = async () => { await api.patch('/notifications/read-all'); setNotifications((current) => current.map((notification) => ({ ...notification, readAt: new Date().toISOString() }))); };
  const markRead = async (id) => { await api.patch(`/notifications/${id}/read`); setNotifications((current) => current.map((notification) => notification._id === id ? { ...notification, readAt: new Date().toISOString() } : notification)); };
  const clearNotification = async (event, id) => {
    event.stopPropagation();
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications((current) => current.filter((notification) => notification._id !== id));
    } catch { /* keep the notification visible when clearing fails */ }
  };

  return <div className="relative" ref={ref}>
    <button type="button" onClick={() => setOpen(!open)} className="relative p-2 rounded-xl text-gray-500 hover:bg-gray-100" aria-label="Notifications">
      <span className="text-lg">🔔</span>{unread > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-gray-100 shadow-xl z-50 overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-gray-100"><p className="font-bold text-gray-900">Notifications</p>{unread > 0 && <button type="button" onClick={markAllRead} className="text-xs text-blue-600 hover:underline">Mark all read</button>}</div>
      <div className="max-h-80 overflow-y-auto">{notifications.length === 0 ? <p className="p-5 text-sm text-gray-400">No notifications yet.</p> : notifications.slice(0, 10).map((notification) => <div key={notification._id} role="button" tabIndex={0} onClick={() => markRead(notification._id)} onKeyDown={(event) => event.key === 'Enter' && markRead(notification._id)} className={`relative w-full text-left p-3 pr-10 border-b border-gray-50 cursor-pointer ${notification.readAt ? 'bg-white' : 'bg-blue-50/60'}`}><button type="button" onClick={(event) => clearNotification(event, notification._id)} className="absolute top-3 right-3 w-6 h-6 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 text-lg leading-none" aria-label={`Clear ${notification.title}`}>×</button><p className="text-sm font-semibold text-gray-800">{notification.title}</p><p className="text-xs text-gray-600 mt-1">{notification.message}</p><p className="text-[11px] text-gray-400 mt-1">{new Date(notification.createdAt).toLocaleString('en-IN')}</p></div>)}</div>
    </div>}
  </div>;
};

export default NotificationBell;
