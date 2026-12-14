import { useEffect, useRef, useState } from "react";
import { FolderOpen, UserRoundCheck, X } from "lucide-react";
import { canRegister, discardDraft, pendingDraft, returning, useSession } from "../auth";
import { projects, type Card, type Listing, type Project } from "../api/projects";
import { cash } from "../format";
import { categories } from "../templates";
import type { Form } from "../types";

type Props = {
  form: Form; complete: boolean; dirty: boolean;
  restore: (form: Form, page: number, confirmed: boolean) => void;
};

const date = (iso: string) => new Date(iso).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });

export function Projects({ form, complete, dirty, restore }: Props) {
  const session = useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [current, setCurrent] = useState<Project>();
  const [title, setTitle] = useState("");
  const [list, setList] = useState<Listing>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [keep, setKeep] = useState(false);
  const [draft, setDraft] = useState(pendingDraft);
  const welcomed = useRef(false);
  const token = session.token;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!draft) return;
    const timer = window.setInterval(() => {
      if (!pendingDraft()) setDraft(undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [draft]);
  useEffect(() => {
    if (!session.loading && !welcomed.current && (session.message && session.login || returning && draft)) {
      welcomed.current = true;
      show();
    }
  }, [session.loading, session.message, token]);

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setNotice("");
    setError("");
    try { await task(controller.signal); }
    catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "No se pudo completar la operación.");
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }

  function api<T>(path: string, method: string, signal: AbortSignal, body?: object) {
    return projects<T>(token!, path, method, signal, session.expire!, body);
  }

  function refresh(cursor?: string) {
    void run(async signal => {
      const page = await api<Listing>(cursor ? "?cursor=" + encodeURIComponent(cursor) : "", "GET", signal);
      if (!signal.aborted) {
        const items = [...(cursor && list ? list.items : []), ...page.items];
        setList({ ...page, items: [...new Map(items.map(item => [item.projectId, item])).values()] });
      }
    });
  }

  function show() {
    if (!dialog.current || dialog.current.open) return;
    setTitle(current?.title || form.business || form.product || "");
    setNotice("");
    setError("");
    dialog.current.showModal();
    if (token) refresh();
  }

  function resume(data: Form, page: number, confirmed: boolean) {
    if (dirty && !window.confirm("Se reemplazarán los cambios del formulario actual. ¿Continuar?")) return false;
    dialog.current?.close();
    restore(data, page, confirmed);
    return true;
  }

  function select(card: Card) {
    void run(async signal => {
      const project = await api<Project>("/" + card.projectId, "GET", signal);
      const done = project.status === "completed";
      if (!signal.aborted && resume(project.formData, done ? 5 : 1, done)) setCurrent(project);
    });
  }

  function save(done: boolean, query = false, copy = false) {
    const previous = copy ? undefined : current;
    void run(async signal => {
      const project = await api<Project>(previous ? "/" + previous.projectId : "",
        previous ? "PUT" : "POST", signal, {
          title: title.trim(), status: done ? "completed" : "draft",
          formData: form, revision: previous?.revision, saveQuery: query,
        });
      if (signal.aborted) return;
      setCurrent(project);
      setList(old => ({ nextCursor: old?.nextCursor ?? null,
        items: [project, ...(old?.items ?? []).filter(row => row.projectId !== project.projectId)] }));
      setNotice(query ? "Simulación guardada en el proyecto." : "Emprendimiento guardado.");
    });
  }

  function remove(card: Card) {
    if (!window.confirm("¿Eliminar «" + card.title + "» y sus consultas? Esta acción no se puede deshacer.")) return;
    void run(async signal => {
      await api("/" + card.projectId + "?revision=" + card.revision, "DELETE", signal);
      if (signal.aborted) return;
      if (current?.projectId === card.projectId) setCurrent(undefined);
      setList(old => old && { ...old, items: old.items.filter(row => row.projectId !== card.projectId) });
      setNotice("Proyecto eliminado. El formulario actual sigue en esta pestaña.");
    });
  }

  function clearDraft() { discardDraft(); setDraft(undefined); }
  const blocked = busy || !title.trim();
  return <>
    <button className="light project-button" onClick={show} aria-haspopup="dialog">
      {token ? <UserRoundCheck aria-hidden /> : <FolderOpen aria-hidden />}
      Mis emprendimientos{token && <span className="signed">Sesión activa</span>}
    </button>
    <dialog ref={dialog} className="projects" aria-labelledby="projects-title"
      onClose={() => { request.current?.abort(); setBusy(false); }}>
      <div className="row">
        <h2 id="projects-title">Mis emprendimientos</h2>
        <button className="light" aria-label="Cerrar ventana" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      {session.message && <p role="alert">{session.message}</p>}
      <details>
        <summary>Privacidad, uso de IA y eliminación de datos</summary>
        <p>Al guardar un proyecto se conservan su nombre, el formulario con tu producto, descripción,
          materiales, costos y ventas, y los resultados de las simulaciones que guardes.
          Puedes eliminar cada proyecto junto con sus simulaciones.</p>
        <p>Al consultar un asistente, Amazon Bedrock puede recibir la categoría, el producto, su
          descripción, nombres y unidades de insumos o métricas financieras del plan.
          Evita datos personales innecesarios. Se registra el consumo de IA para controlar las cuotas.</p>
        <p>Revisa las sugerencias antes de aplicarlas. Las respuestas no se guardan en tu proyecto.
          Los precios de referencia son simulados y las proyecciones no garantizan ganancias.</p>
        <p><strong>Responsable:</strong> Maria Fernanda Velderrain Parra.
          Rendei es un prototipo educativo y tecnológico desarrollado
          para el Hackathon AWS desde Cero 2026.</p>
        <p><strong>Contacto y soporte:</strong>{" "}
          <a href="mailto:mafervelde@gmail.com">mafervelde@gmail.com</a>.
          Puedes solicitar acceso, corrección o eliminación de tus datos
          mediante este correo.</p>
        <p>Para solicitar la eliminación de tu cuenta, escribe preferentemente
          desde el correo asociado a ella. Se verificará tu identidad antes
          de procesar la solicitud. No compartas contraseñas ni códigos
          de verificación.</p>
        <p>La eliminación de cuenta se gestiona manualmente e incluye
          los proyectos, simulaciones y datos personales asociados,
          conforme al procedimiento de soporte. Las métricas agregadas
          que no identifiquen al usuario podrán conservarse.</p>
      </details>
      {draft && <article>
        <h3>Tu borrador temporal</h3>
        <p>Puedes retomar los datos que conservaste antes de iniciar sesión.</p>
        <div className="actions">
          <button onClick={() => {
            const saved = pendingDraft();
            if (!saved || resume(saved, 1, false)) { setCurrent(undefined); clearDraft(); }
          }}>Restaurar borrador</button>
          <button className="light" onClick={clearDraft}>Descartar borrador</button>
        </div>
      </article>}
      {session.loading && <p role="status">Verificando sesión…</p>}
      {!token && !session.loading && <>
        <p>Inicia sesión para guardar y consultar tus proyectos. Puedes seguir calculando como invitado.</p>
        {session.login && <>
          <label className="keep"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
            Conservar este formulario en la pestaña durante 15 minutos</label>
          <div className="actions">
            <button onClick={() => session.login?.(keep ? form : undefined, false)}>Iniciar sesión</button>
            {canRegister && <button className="light"
              onClick={() => session.login?.(keep ? form : undefined, true)}>Crear cuenta</button>}
          </div>
          <p>Para recuperar tu contraseña, abre el inicio de sesión y selecciona la opción de contraseña olvidada en Cognito.</p>
        </>}
      </>}
      {token && <>
        <div className="row">
          <strong>Sesión activa</strong>
          <button className="reset-example" onClick={session.logout}>Cerrar sesión</button>
        </div>
        <label>Nombre del proyecto
          <input className="input" value={title} onChange={e => setTitle(e.target.value)} maxLength={100} />
        </label>
        <p>{categories[form.category as keyof typeof categories].label} · {complete ? "Cálculo completo" : "Borrador"}</p>
        <div className="actions">
          <button disabled={blocked} onClick={() => save(complete)}>
            {current ? "Actualizar emprendimiento" : "Guardar emprendimiento"}
          </button>
          {current && <button className="light" disabled={blocked} onClick={() => save(complete, false, true)}>
            Guardar como nuevo</button>}
          {complete && <button className="light" disabled={blocked} onClick={() => save(false)}>Guardar borrador</button>}
          <button className="light" disabled={blocked || !complete || (current?.savedQueries.length ?? 0) >= 10}
            onClick={() => save(true, true)}>Guardar simulación</button>
        </div>
        <p className="hint">Guardar simulación también guarda el formulario actual y su resultado.</p>
        {busy && <p role="status">Consultando tus proyectos…</p>}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {current && <details open>
          <summary>Consultas guardadas · {current.savedQueries.length} de 10</summary>
          {!current.savedQueries.length && <p>Todavía no has guardado simulaciones.</p>}
          {current.savedQueries.map((query, i) => <article key={i}>
            <strong>{date(query.createdAt)} · {query.formData.product}</strong>
            <p>Ganancia original {cash(query.summary.profit)} · Simulada {cash(query.summary.scenarioProfit)}</p>
            <button className="light" disabled={busy} onClick={() => resume(query.formData, 6, true)}>
              Recuperar simulación {i + 1}</button>
          </article>)}
        </details>}
        <div className="row"><h3>Proyectos guardados</h3>
          <button className="reset-example" disabled={busy} onClick={() => refresh()}>Actualizar lista</button>
        </div>
        {!busy && list?.items.length === 0 && <p>Aún no tienes emprendimientos guardados.</p>}
        {list?.items.map(card => <article key={card.projectId}>
          <h3>{card.title}</h3>
          <p>{categories[card.category].label} · {card.status === "draft" ? "Borrador" : "Completo"}
            {current?.projectId === card.projectId && " · En edición"}<br />Último cambio · {date(card.updatedAt)}</p>
          {card.summary && <p>Precio {cash(card.summary.salePrice)} · Ganancia mensual {cash(card.summary.profit)}</p>}
          <div className="actions">
            <button disabled={busy} onClick={() => select(card)}>Abrir y continuar</button>
            <button disabled={busy} className="reset-example" onClick={() => remove(card)}>Eliminar</button>
          </div>
        </article>)}
        {list?.nextCursor && <button className="light" disabled={busy}
          onClick={() => refresh(list.nextCursor!)}>Ver más proyectos</button>}
      </>}
    </dialog>
  </>;
}
