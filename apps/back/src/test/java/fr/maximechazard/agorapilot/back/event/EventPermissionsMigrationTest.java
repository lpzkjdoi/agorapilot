package fr.maximechazard.agorapilot.back.event;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** {@code V9__droits_evenements.sql} sur une base qui a déjà des comptes. */
class EventPermissionsMigrationTest {

    private final DriverManagerDataSource dataSource = new DriverManagerDataSource(
            "jdbc:h2:mem:agorapilot_event_permissions;DB_CLOSE_DELAY=-1;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE", "sa", "");
    private final JdbcTemplate jdbc = new JdbcTemplate(dataSource);

    private void migrateTo(String version) {
        Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").target(version).load().migrate();
    }

    private void account(long id, String... permissions) {
        jdbc.update("INSERT INTO user_accounts (id, username, password_hash, status, password_changed_at) "
                + "VALUES (?, ?, 'x', 'ACTIVE', CURRENT_TIMESTAMP)", id, "compte" + id);
        for (String permission : permissions) {
            jdbc.update("INSERT INTO user_permissions (user_id, permission) VALUES (?, ?)", id, permission);
        }
    }

    private List<String> eventPermissionsOf(long id) {
        return jdbc.queryForList("SELECT permission FROM user_permissions WHERE user_id = ? "
                + "AND permission LIKE 'EVENTS%' ORDER BY permission", String.class, id);
    }

    @Test
    void calqueLesDroitsSurCeuxDesCampagnesEtLesDonneAuxAdministrateurs() {
        migrateTo("8");
        account(1, "PUBLICATIONS_READ", "CAMPAIGNS_READ", "MEDIAS_READ");
        account(2, "CAMPAIGNS_READ", "CAMPAIGNS_WRITE");
        account(3, "USERS_MANAGE");
        account(4, "MEDIAS_READ");
        // Premier compte d'une base neuve : il a déjà tous les droits.
        account(5, "CAMPAIGNS_READ", "CAMPAIGNS_WRITE", "USERS_MANAGE", "EVENTS_READ", "EVENTS_WRITE");

        migrateTo("9");

        assertThat(eventPermissionsOf(1)).containsExactly("EVENTS_READ");
        assertThat(eventPermissionsOf(2)).containsExactly("EVENTS_READ", "EVENTS_WRITE");
        assertThat(eventPermissionsOf(3)).containsExactly("EVENTS_READ", "EVENTS_WRITE");
        assertThat(eventPermissionsOf(4)).isEmpty();
        assertThat(eventPermissionsOf(5)).containsExactly("EVENTS_READ", "EVENTS_WRITE");
    }
}
