import { useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  Mail,
  ShieldCheck,
  Trees,
  UserRound
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';

const initialRegisterForm = {
  first_name: '',
  last_name: '',
  email: '',
  password: ''
};

const initialLoginForm = {
  email: '',
  password: ''
};

function Feature({ icon: Icon, title, description }) {
  return (
    <div className="rounded-3xl border border-white/50 bg-white/12 p-5 backdrop-blur-sm">
      <div className="mb-4 inline-flex rounded-2xl bg-white/15 p-3 text-white">
        <Icon size={20} />
      </div>
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-white/75">{description}</p>
    </div>
  );
}

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('register');
  const [registerForm, setRegisterForm] = useState(initialRegisterForm);
  const [loginForm, setLoginForm] = useState(initialLoginForm);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleRegister(event) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: registerForm
      });
      onAuthenticated(data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: loginForm
      });
      onAuthenticated(data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-7xl gap-6 lg:grid-cols-[1.1fr,0.9fr]">
        <section className="auth-hero panel overflow-hidden bg-gradient-to-br from-teal-700 via-cyan-700 to-emerald-600 p-8 text-white sm:p-10 lg:p-12">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white/90">
              <Trees size={16} />
              Oila tarixini bir joyga jamlang
            </div>
            <h1 className="mt-8 max-w-2xl text-4xl font-semibold leading-tight sm:text-5xl">
              Zamonaviy, interaktiv va xavfsiz “Oila Shajarasi” platformasi
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/78 sm:text-lg">
              Har bir foydalanuvchi o‘zining noyob ID si bilan kiradi, oilasini
              taklif qiladi va bitta vizual daraxt ichida ulanishlarni boshqaradi.
            </p>

            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              <Feature
                description="Ro‘yxatdan o‘tgach avtomatik root node yaratiladi va darhol daraxt boshlanadi."
                icon={ShieldCheck}
                title="JWT himoya"
              />
              <Feature
                description="Otam, onam, o‘g‘lim yoki qizim sifatida oddiy tugun yoki ID orqali ulash."
                icon={UserRound}
                title="Aqlli ulanish"
              />
              <Feature
                description="Zoom, pan va chiroyli kartochkalar bilan shajara sxemasi mobil va desktopda."
                icon={Trees}
                title="Interaktiv daraxt"
              />
              <Feature
                description="Profil rasm, tug‘ilgan yil, bio va commentlar har bir node uchun mavjud."
                icon={KeyRound}
                title="Boy profil"
              />
            </div>
          </div>
        </section>

        <section className="panel flex items-center justify-center p-6 sm:p-8">
          <div className="w-full max-w-md">
            <div className="mb-6 rounded-2xl bg-slate-100 p-1">
              <div className="grid grid-cols-2 gap-1">
                <button
                  className={`tab-button ${mode === 'register' ? 'tab-button-active' : ''}`}
                  onClick={() => setMode('register')}
                  type="button"
                >
                  Ro‘yxatdan o‘tish
                </button>
                <button
                  className={`tab-button ${mode === 'login' ? 'tab-button-active' : ''}`}
                  onClick={() => setMode('login')}
                  type="button"
                >
                  Kirish
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-teal-600">
                {mode === 'register' ? 'Yangi profil' : 'Xush kelibsiz'}
              </p>
              <h2 className="mt-3 text-3xl font-semibold text-slate-950">
                {mode === 'register'
                  ? 'Oilangiz daraxtini bugun boshlang'
                  : 'Shajarangizga qayta kiring'}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {mode === 'register'
                  ? 'Ism, familiya, email va parol bilan ro‘yxatdan o‘ting. Sizga avtomatik UNIQUE ID yaratiladi, masalan: aa000001.'
                  : 'Email va parolingiz bilan shajara boshqaruviga o‘ting.'}
              </p>
            </div>

            {error ? (
              <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            ) : null}

            {mode === 'register' ? (
              <form className="mt-6 space-y-4" onSubmit={handleRegister}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="field">
                    <span>Ism</span>
                    <div className="input-shell">
                      <UserRound size={16} />
                      <input
                        onChange={(event) =>
                          setRegisterForm((current) => ({
                            ...current,
                            first_name: event.target.value
                          }))
                        }
                        placeholder="Ismingiz"
                        required
                        value={registerForm.first_name}
                      />
                    </div>
                  </label>
                  <label className="field">
                    <span>Familiya</span>
                    <div className="input-shell">
                      <UserRound size={16} />
                      <input
                        onChange={(event) =>
                          setRegisterForm((current) => ({
                            ...current,
                            last_name: event.target.value
                          }))
                        }
                        placeholder="Familiyangiz"
                        required
                        value={registerForm.last_name}
                      />
                    </div>
                  </label>
                </div>

                <label className="field">
                  <span>Email</span>
                  <div className="input-shell">
                    <Mail size={16} />
                    <input
                      onChange={(event) =>
                        setRegisterForm((current) => ({
                          ...current,
                          email: event.target.value
                        }))
                      }
                      placeholder="email@example.com"
                      required
                      type="email"
                      value={registerForm.email}
                    />
                  </div>
                </label>

                <label className="field">
                  <span>Parol</span>
                  <div className="input-shell">
                    <KeyRound size={16} />
                    <input
                      minLength={6}
                      onChange={(event) =>
                        setRegisterForm((current) => ({
                          ...current,
                          password: event.target.value
                        }))
                      }
                      placeholder="Kamida 6 ta belgi"
                      required
                      type="password"
                      value={registerForm.password}
                    />
                  </div>
                </label>

                <button className="btn-primary w-full" disabled={loading} type="submit">
                  {loading ? 'Yaratilmoqda...' : 'Akkaunt yaratish'}
                  <ArrowRight size={16} />
                </button>
              </form>
            ) : (
              <form className="mt-6 space-y-4" onSubmit={handleLogin}>
                <label className="field">
                  <span>Email</span>
                  <div className="input-shell">
                    <Mail size={16} />
                    <input
                      onChange={(event) =>
                        setLoginForm((current) => ({
                          ...current,
                          email: event.target.value
                        }))
                      }
                      placeholder="email@example.com"
                      required
                      type="email"
                      value={loginForm.email}
                    />
                  </div>
                </label>

                <label className="field">
                  <span>Parol</span>
                  <div className="input-shell">
                    <KeyRound size={16} />
                    <input
                      onChange={(event) =>
                        setLoginForm((current) => ({
                          ...current,
                          password: event.target.value
                        }))
                      }
                      placeholder="Parolingiz"
                      required
                      type="password"
                      value={loginForm.password}
                    />
                  </div>
                </label>

                <button className="btn-primary w-full" disabled={loading} type="submit">
                  {loading ? 'Tekshirilmoqda...' : 'Kirish'}
                  <ArrowRight size={16} />
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
