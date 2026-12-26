-- Les événements qu'annonce une publication (résumé du week-end : plusieurs), cf.
-- docs/proposals/2026-12-26-entite-evenement.md.
--
-- Suppression en cascade : une version antérieure de l'application, qui ne connaît
-- pas cette table, doit pouvoir continuer à supprimer une publication.
CREATE TABLE publication_events (
    publication_id BIGINT NOT NULL,
    event_id       BIGINT NOT NULL,
    CONSTRAINT publication_events_pkey PRIMARY KEY (publication_id, event_id),
    CONSTRAINT publication_events_publication_id_fkey
        FOREIGN KEY (publication_id) REFERENCES publications (id) ON DELETE CASCADE,
    CONSTRAINT publication_events_event_id_fkey
        FOREIGN KEY (event_id) REFERENCES local_events (id) ON DELETE CASCADE
);

CREATE INDEX publication_events_event_id_idx ON publication_events (event_id);
