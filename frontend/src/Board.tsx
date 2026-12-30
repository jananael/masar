import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { ArrowRightLeft, CalendarClock, Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Avatar } from "./Avatar";
import { daysUntil, describeDeadline, formatAgo } from "./dates";
import { STATUS_LABEL, STATUSES, type Application, type Status } from "./types";

interface Props {
  applications: Application[];
  onlyStatus: Status | null;
  onMove: (application: Application, to: Status) => void;
  onOpen: (id: number) => void;
  onAdd: (status: Status) => void;
}

export function Board({ applications, onlyStatus, onMove, onOpen, onAdd }: Props) {
  const [dragging, setDragging] = useState<Application | null>(null);
  const sensors = useSensors(
    // A small distance (mouse) or a long press (touch) separates a drag from a click or a scroll.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const find = (id: string | number) => applications.find((a) => a.id === id) ?? null;

  function moveByButton(application: Application, to: Status) {
    onMove(application, to);
    // The card is now in another column, so return keyboard focus to it there.
    setTimeout(
      () => document.getElementById(`card-${application.id}`)?.focus({ preventScroll: true }),
      50,
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      // Cards are not keyboard-draggable; the Move button does that job instead.
      accessibility={{ announcements: SILENT, screenReaderInstructions: { draggable: "" } }}
      onDragStart={({ active }) => setDragging(find(active.id))}
      onDragCancel={() => setDragging(null)}
      onDragEnd={({ active, over }) => {
        setDragging(null);
        const application = find(active.id);
        if (application && over) onMove(application, over.id as Status);
      }}
    >
      <div className={onlyStatus ? "board single" : "board"}>
        {STATUSES.filter((s) => !onlyStatus || s === onlyStatus).map((s) => {
          const cards = applications.filter((a) => a.status === s);
          return (
            <Column key={s} status={s} count={cards.length} onAdd={() => onAdd(s)}>
              {cards.map((a) => (
                <Card key={a.id} application={a} onMove={moveByButton} onOpen={onOpen} />
              ))}
            </Column>
          );
        })}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <article className={`card lifted ${dragging.status}`}>
            <CardText application={dragging} />
          </article>
        )}
      </DragOverlay>
    </DndContext>
  );
}

const SILENT = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
};

interface ColumnProps {
  status: Status;
  count: number;
  onAdd: () => void;
  children: ReactNode;
}

function Column({ status, count, onAdd, children }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      className={`column ${status}${isOver ? " over" : ""}`}
      aria-labelledby={`column-${status}`}
    >
      <header>
        <h2 id={`column-${status}`} className="column-title">
          {STATUS_LABEL[status]} <span className="count">{count}</span>
        </h2>
        <button
          className="icon-button"
          aria-label={`Add to ${STATUS_LABEL[status]}`}
          title={`Add to ${STATUS_LABEL[status]}`}
          onClick={onAdd}
        >
          <Plus />
        </button>
      </header>
      {count > 0 ? <div className="cards">{children}</div> : <p className="column-empty">Nothing here</p>}
    </section>
  );
}

interface CardProps {
  application: Application;
  onMove: (application: Application, to: Status) => void;
  onOpen: (id: number) => void;
}

function Card({ application, onMove, onOpen }: CardProps) {
  const [choosing, setChoosing] = useState(false);
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: application.id });
  const name = `${application.title} at ${application.company}`;
  return (
    <article ref={setNodeRef} {...listeners} className={isDragging ? "card dragging" : "card"}>
      <CardText application={application} onOpen={onOpen} />
      <footer>
        <span className="muted">{formatAgo(application.updated_at)}</span>
        <button
          className="move-button"
          aria-expanded={choosing}
          aria-label={choosing ? `Cancel moving ${name}` : `Move ${name}`}
          onClick={() => setChoosing(!choosing)}
        >
          {choosing ? <X aria-hidden="true" /> : <ArrowRightLeft aria-hidden="true" />}
          {choosing ? "Cancel" : "Move"}
        </button>
      </footer>
      {choosing && (
        <div className="move-options" role="group" aria-label={`Move ${name} to`}>
          {STATUSES.filter((s) => s !== application.status).map((s) => (
            <button key={s} className={`pill ${s}`} onClick={() => onMove(application, s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

function CardText({ application: a, onOpen }: { application: Application; onOpen?: (id: number) => void }) {
  // After applying, the deadline no longer matters.
  const deadline = a.status === "saved" ? a.deadline : null;
  return (
    <>
      <div className="card-head">
        <Avatar name={a.company} />
        <div>
          <h3 dir="auto">
            {onOpen ? (
              <button id={`card-${a.id}`} className="card-title" onClick={() => onOpen(a.id)}>
                {a.title}
              </button>
            ) : (
              <span className="card-title">{a.title}</span>
            )}
          </h3>
          <p dir="auto">{a.company}</p>
          {a.location && <p dir="auto">{a.location}</p>}
        </div>
      </div>
      {deadline && (
        <p className={daysUntil(deadline) <= 3 ? "badge urgent" : "badge"}>
          <CalendarClock aria-hidden="true" />
          {describeDeadline(deadline)}
        </p>
      )}
    </>
  );
}
