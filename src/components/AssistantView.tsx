import { useState, type FormEvent } from 'react';
import { ArrowUp, Bot, LoaderCircle, Sparkles } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type { AuthSession } from '../types/nuam.ts';
import { nuamApi } from '../lib/api.ts';

interface AssistantViewProps {
  session: AuthSession;
  onRefreshed: (session: AuthSession) => void;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const STARTER_QUESTIONS = [
  'Resume las calificaciones tributarias recientes.',
  '¿Cuántas calificaciones siguen en borrador?',
  'Resume el estado de los lotes DJ1948 recientes.',
];

export function AssistantView({ session, onRefreshed }: AssistantViewProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const sendMessage = async (text: string) => {
    const message = text.trim();
    if (!message || sending) return;

    setDraft('');
    setError(null);
    setMessages((current) => [...current, { role: 'user', content: message }]);
    setSending(true);

    try {
      const result = await nuamApi.askAssistant(session, message, onRefreshed);
      setMessages((current) => [
        ...current,
        { role: 'assistant', content: result.response },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible consultar el asistente.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(draft);
  };

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto flex min-h-[min(72vh,760px)] max-w-5xl flex-col gap-5">
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-graphite-200 bg-white p-6 shadow-xs dark:border-graphite-800 dark:bg-graphite-900"
        >
          <div className="flex items-start gap-4">
            <motion.div
              whileHover={{ rotate: 8, scale: 1.05 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-xl bg-gradient-to-br from-galaxy-900 to-galaxy-700 p-3 text-rosegold-200 border border-rosegold-300/35"
            >
              <Sparkles aria-hidden="true" size={22} />
            </motion.div>
            <div>
              <p className="text-xs font-mono font-semibold uppercase tracking-[0.12em] text-rosegold-600 dark:text-rosegold-300">
                Asistente Operativo NUAM
              </p>
              <h1 className="mt-1 text-xl font-bold font-display text-graphite-900 dark:text-white">
                Consulta tus datos tributarios
              </h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-graphite-600 dark:text-graphite-300">
                Responde usando calificaciones y lotes DJ1948 del mercado asignado a tu cuenta.
                No reemplaza la revisión profesional ni presenta declaraciones.
              </p>
            </div>
          </div>
        </motion.header>

        <div
          className="flex flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-graphite-200 bg-white p-5 shadow-xs dark:border-graphite-800 dark:bg-graphite-900"
          aria-live="polite"
          aria-label="Conversación con el asistente"
        >
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="my-auto"
            >
              <div className="mx-auto flex max-w-md flex-col items-center text-center">
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <Bot className="text-celeste-600 dark:text-celeste-400" size={32} />
                </motion.div>
                <p className="mt-3 text-sm text-graphite-600 dark:text-graphite-300">
                  Pregunta por estados, montos agregados o cargas recientes de tu mercado.
                </p>
              </div>
              <div className="mt-6 grid gap-2 sm:grid-cols-3">
                {STARTER_QUESTIONS.map((question, idx) => (
                  <motion.button
                    key={question}
                    type="button"
                    disabled={sending}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.08 + idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => void sendMessage(question)}
                    className="rounded-xl border border-graphite-200 px-4 py-3 text-left text-sm text-graphite-800 transition-colors hover:border-celeste-400 hover:bg-celeste-50/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-graphite-700 dark:text-graphite-100 dark:hover:bg-graphite-800 cursor-pointer"
                  >
                    {question}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-4">
              <AnimatePresence initial={false}>
                {messages.map((message, index) => (
                  <motion.div
                    key={`${message.role}-${index}`}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                      message.role === 'user'
                        ? 'ml-auto bg-galaxy-900 text-white dark:bg-rosegold-300 dark:text-graphite-950 font-medium'
                        : 'mr-auto border border-graphite-200 bg-graphite-50 text-graphite-900 dark:border-graphite-700 dark:bg-graphite-800 dark:text-white'
                    }`}
                  >
                    {message.content}
                  </motion.div>
                ))}
                {sending && (
                  <motion.div
                    key="assistant-thinking"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="mr-auto flex items-center gap-2 rounded-2xl bg-graphite-50 px-4 py-3 text-sm text-graphite-600 dark:bg-graphite-800 dark:text-graphite-200"
                  >
                    <LoaderCircle className="animate-spin text-celeste-500" size={16} aria-hidden="true" />
                    Consultando datos NUAM…
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="alert"
              className="rounded-xl border border-crimson-200 bg-crimson-50 px-4 py-3 text-sm text-crimson-700 dark:border-crimson-800 dark:bg-crimson-950/40 dark:text-crimson-300"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 rounded-2xl border border-graphite-200 bg-white p-3 shadow-xs dark:border-graphite-800 dark:bg-graphite-900 focus-within:ring-2 focus-within:ring-celeste-500/60 transition-shadow"
        >
          <label className="sr-only" htmlFor="assistant-message">
            Escribe una consulta
          </label>
          <input
            id="assistant-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={2000}
            placeholder="Escribe una consulta sobre NUAM…"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-graphite-900 outline-none placeholder:text-graphite-400 dark:text-white dark:placeholder:text-graphite-400"
          />
          <motion.button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Enviar consulta"
            whileTap={{ scale: 0.94 }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-galaxy-900 text-white transition-colors hover:bg-galaxy-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-rosegold-300 dark:text-graphite-950 cursor-pointer"
          >
            <ArrowUp size={18} />
          </motion.button>
        </form>
        <p className="text-center text-xs text-graphite-500 dark:text-graphite-400">
          Límite: 10 consultas por usuario cada hora. No envíes datos personales o credenciales.
        </p>
      </section>
    </MotionConfig>
  );
}
