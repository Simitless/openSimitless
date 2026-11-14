import { useNavigate, useParams } from "@tanstack/react-router";
import EntryDetail from "../components/EntryDetail";

/**
 * Full-page entry route — a thin shell around `EntryDetail`, which also
 * powers the popup editor (`EntryPopup.tsx`, B15). `onNavigate` (create new /
 * duplicate) becomes a real route change here, since there's no underlying
 * list to stay mounted over.
 */
export default function EntryPage() {
  const { workspaceId, appId, typeId, entryId } = useParams({
    from: "/w/$workspaceId/a/$appId/t/$typeId/e/$entryId",
  });
  const navigate = useNavigate();

  return (
    <EntryDetail
      key={entryId}
      workspaceId={workspaceId}
      appId={appId}
      typeId={typeId}
      entryId={entryId}
      // Up one: a record's address is its table's with `/e/…` on the end, so
      // closing it lands on that table rather than on the app's front page.
      onClose={() =>
        void navigate({
          to: "/w/$workspaceId/a/$appId/t/$typeId",
          params: { workspaceId, appId, typeId },
        })
      }
      onNavigate={(newEntryId) =>
        void navigate({
          to: "/w/$workspaceId/a/$appId/t/$typeId/e/$entryId",
          params: { workspaceId, appId, typeId, entryId: newEntryId },
        })
      }
    />
  );
}
