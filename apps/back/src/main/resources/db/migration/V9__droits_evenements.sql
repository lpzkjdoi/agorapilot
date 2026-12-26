-- Droits `events:*` pour les comptes existants, calqués sur ceux des campagnes :
-- les profils Lecteur, Rédacteur et Diffuseur gardent ainsi leur contenu.
--
-- Qui administre les comptes les reçoit tous les deux : on ne peut donner que les
-- droits qu'on détient, et personne ne pourrait sinon les attribuer.
INSERT INTO user_permissions (user_id, permission)
SELECT DISTINCT held.user_id, 'EVENTS_READ'
FROM user_permissions held
WHERE held.permission IN ('CAMPAIGNS_READ', 'USERS_MANAGE')
  AND NOT EXISTS (SELECT 1 FROM user_permissions known
                  WHERE known.user_id = held.user_id AND known.permission = 'EVENTS_READ');

INSERT INTO user_permissions (user_id, permission)
SELECT DISTINCT held.user_id, 'EVENTS_WRITE'
FROM user_permissions held
WHERE held.permission IN ('CAMPAIGNS_WRITE', 'USERS_MANAGE')
  AND NOT EXISTS (SELECT 1 FROM user_permissions known
                  WHERE known.user_id = held.user_id AND known.permission = 'EVENTS_WRITE');
