// SPDX-License-Identifier: Apache-2.0
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Button,
  CardWithHeader,
  Container,
  Empty,
  ErrorNote,
  Field,
  Input,
  PageHeader,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  Textarea,
} from "@graalsystems/react";

import * as api from "./api";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "ready"; user: api.User; notes: api.Note[] }
  | { kind: "failed"; message: string };

/** What the page shows, read from the server. */
async function read(): Promise<State> {
  try {
    const [user, notes] = await Promise.all([api.me(), api.notes()]);
    return { kind: "ready", user, notes };
  } catch (error) {
    return error instanceof api.SignInNeeded
      ? { kind: "signed-out" }
      : { kind: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

export function App() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let current = true;
    void read().then((next) => {
      if (current) setState(next);
    });
    return () => {
      current = false;
    };
  }, []);

  const reload = useCallback(async () => setState(await read()), []);

  return (
    <Container className="py-10">
      {state.kind === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.kind === "failed" && <ErrorNote>{state.message}</ErrorNote>}
      {state.kind === "signed-out" && (
        <Empty title="Sign in to see the notes" action={<Button asChild><a href="/auth/login">Sign in</a></Button>}>
          This application signs you in with your organisation&apos;s account.
        </Empty>
      )}
      {state.kind === "ready" && <Notes user={state.user} notes={state.notes} onChange={reload} />}
    </Container>
  );
}

function Notes({ user, notes, onChange }: { user: api.User; notes: api.Note[]; onChange: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    try {
      await api.addNote(title, body);
      setTitle("");
      setBody("");
      await onChange();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notes"
        description={`Signed in as ${user.name}.`}
        actions={
          <Button
            variant="outline"
            onClick={() => {
              void api.signOut().then(onChange);
            }}
          >
            Sign out
          </Button>
        }
      />
      <CardWithHeader title="Write a note">
        <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <Field label="Title">
            {(props) => <Input {...props} value={title} required maxLength={200} onChange={(e) => setTitle(e.target.value)} />}
          </Field>
          <Field label="Text" hint="Optional.">
            {(props) => <Textarea {...props} value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} />}
          </Field>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div>
            <Button type="submit" disabled={saving || !title.trim()}>
              Save the note
            </Button>
          </div>
        </form>
      </CardWithHeader>
      {notes.length === 0 ? (
        <Empty title="No note yet">The notes you write appear here.</Empty>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Title</TH>
              <TH>Text</TH>
              <TH>Author</TH>
              <TH>Written</TH>
            </TR>
          </THead>
          <TBody>
            {notes.map((note) => (
              <TR key={note.id}>
                <TD>{note.title}</TD>
                <TD className="text-muted-foreground">{note.body}</TD>
                <TD>{note.author}</TD>
                <TD>{new Date(note.createdAt).toLocaleString()}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}
