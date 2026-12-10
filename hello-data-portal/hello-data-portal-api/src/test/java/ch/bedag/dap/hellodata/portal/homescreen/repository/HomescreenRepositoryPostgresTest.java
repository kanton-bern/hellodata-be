/*
 * Copyright © 2024, Kanton Bern
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *     * Redistributions of source code must retain the above copyright
 *       notice, this list of conditions and the following disclaimer.
 *     * Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *     * Neither the name of the <organization> nor the
 *       names of its contributors may be used to endorse or promote products
 *       derived from this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE FOR ANY
 * DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
 * ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */
package ch.bedag.dap.hellodata.portal.homescreen.repository;

import ch.bedag.dap.hellodata.commons.metainfomodel.entity.HdContextEntity;
import ch.bedag.dap.hellodata.commons.sidecars.context.HdContextType;
import ch.bedag.dap.hellodata.portal.base.config.PersistenceConfig;
import ch.bedag.dap.hellodata.portal.homescreen.data.FavouriteItemType;
import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenFavouriteEntity;
import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenLayoutEntity;
import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenRecentItemEntity;
import ch.bedag.dap.hellodata.portalcommon.dashboard_access.entity.DashboardAccessEntity;
import ch.bedag.dap.hellodata.portalcommon.user.entity.UserEntity;
import io.nats.client.Connection;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Runs the homescreen migration, constraints and the recents query against a real PostgreSQL. */
@SpringBootTest
@Transactional
@ActiveProfiles("tc-postgres")
@ContextConfiguration(classes = {PersistenceConfig.class})
// the real Liquibase schema (constraints, cascades) instead of the profile's Hibernate-generated one, in its own
// database: the other tc-postgres tests let Hibernate recreate the tables of the shared one, after which Liquibase skips them
@TestPropertySource(properties = {"spring.datasource.url=jdbc:tc:postgresql:15:///homescreen", "spring.liquibase.enabled=true",
        "spring.jpa.hibernate.ddl-auto=none"})
@EnableAutoConfiguration(excludeName = {
        "org.springdoc.webmvc.ui.SwaggerConfig",
        "org.springdoc.webmvc.core.configuration.SpringDocWebMvcConfiguration",
        "org.springdoc.webmvc.core.configuration.MultipleOpenApiSupportConfiguration",
        "org.springdoc.core.configuration.SpringDocConfiguration",
        "org.springdoc.core.properties.SpringDocConfigProperties",
        "org.springdoc.core.properties.SwaggerUiConfigProperties",
        "org.springdoc.core.properties.SwaggerUiOAuthProperties",
        "org.springdoc.core.configuration.SpringDocSecurityConfiguration",
        "org.springframework.boot.security.oauth2.client.autoconfigure.OAuth2ClientAutoConfiguration",
        "org.springframework.boot.security.oauth2.client.autoconfigure.servlet.OAuth2ClientWebSecurityAutoConfiguration",
        "org.springframework.boot.security.oauth2.server.resource.autoconfigure.servlet.OAuth2ResourceServerAutoConfiguration",
        "org.springframework.boot.webclient.autoconfigure.WebClientAutoConfiguration",
        "org.springframework.boot.autoconfigure.web.reactive.function.client.WebClientAutoConfiguration",
        "io.nats.spring.boot.autoconfigure.NatsAutoConfiguration"
})
class HomescreenRepositoryPostgresTest {

    private static final OffsetDateTime NOW = OffsetDateTime.of(2026, 12, 2, 10, 0, 0, 0, ZoneOffset.UTC);

    @Autowired
    private HomescreenLayoutRepository layoutRepository;
    @Autowired
    private HomescreenFavouriteRepository favouriteRepository;
    @Autowired
    private HomescreenRecentRepository recentRepository;
    @Autowired
    private HomescreenRecentItemRepository recentItemRepository;
    @Autowired
    private EntityManager entityManager;
    @MockitoBean
    private SecurityFilterChain securityFilterChain;
    @MockitoBean
    private Connection connection;

    private UserEntity user;

    @BeforeEach
    void setUp() {
        user = persistUser("jane@example.com");
    }

    @Test
    void layout_jsonbRoundTrip_andOneRowPerUser() {
        layoutRepository.saveAndFlush(layout(user.getId(), "{\"schemaVersion\":1,\"widgets\":[]}"));
        entityManager.clear();

        HomescreenLayoutEntity loaded = layoutRepository.findByUserId(user.getId()).orElseThrow();
        assertThat(loaded.getLayout()).contains("\"widgets\"");
        assertThat(loaded.getSettings()).isEqualTo("{}");
        assertThat(loaded.getVersion()).isZero();

        assertThatThrownBy(() -> layoutRepository.saveAndFlush(layout(user.getId(), "{}"))).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void layout_concurrentSaveFromAnotherWindow_failsWithOptimisticLock() {
        layoutRepository.saveAndFlush(layout(user.getId(), "{}"));
        entityManager.clear();
        HomescreenLayoutEntity stale = layoutRepository.findByUserId(user.getId()).orElseThrow();
        entityManager.createNativeQuery("UPDATE homescreen_layout SET version = version + 1").executeUpdate();

        stale.setLayout("{\"schemaVersion\":1,\"widgets\":[]}");

        assertThatThrownBy(() -> layoutRepository.saveAndFlush(stale)).isInstanceOf(ObjectOptimisticLockingFailureException.class);
    }

    @Test
    void favourite_sameItemTwice_isRejected_evenWithoutInstanceName() {
        favouriteRepository.saveAndFlush(favourite(FavouriteItemType.DATA_MART, null, "dd01"));

        assertThatThrownBy(() -> favouriteRepository.saveAndFlush(favourite(FavouriteItemType.DATA_MART, null, "dd01")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void favourite_sameRefIdOnAnotherInstance_isAllowed_andFoundByItsFullKey() {
        favouriteRepository.saveAndFlush(favourite(FavouriteItemType.DASHBOARD, "bd01", "5"));
        favouriteRepository.saveAndFlush(favourite(FavouriteItemType.DASHBOARD, "bd02", "5"));

        assertThat(favouriteRepository.countByUserId(user.getId())).isEqualTo(2);
        assertThat(favouriteRepository.findByUserIdAndItemTypeAndContextKeyAndInstanceNameAndRefId(user.getId(), FavouriteItemType.DASHBOARD, "dd01", "bd02", "5"))
                .isPresent();
    }

    @Test
    void deletingTheUser_removesItsHomescreenRows() {
        layoutRepository.saveAndFlush(layout(user.getId(), "{}"));
        favouriteRepository.saveAndFlush(favourite(FavouriteItemType.DOCUMENTATION, null, "dd01"));
        entityManager.clear();

        entityManager.createNativeQuery("DELETE FROM user_ WHERE id = :id").setParameter("id", user.getId()).executeUpdate();

        assertThat(layoutRepository.findByUserId(user.getId())).isEmpty();
        assertThat(favouriteRepository.countByUserId(user.getId())).isZero();
    }

    @Test
    void recents_latestAccessPerDashboard_newestFirst_caseInsensitiveUser_withinTheWindow() {
        persistDataDomain("dd01");
        persistDataDomain("dd02");
        persistAccess("Jane@Example.com", "dd01", 1, NOW.minusDays(2));
        persistAccess("jane@example.com", "dd01", 1, NOW.minusHours(1));
        persistAccess("jane@example.com", "dd01", 2, NOW.minusHours(3));
        persistAccess("jane@example.com", "dd02", 1, NOW.minusHours(2));
        persistAccess("jane@example.com", "dd01", 3, NOW.minusDays(100));
        persistAccess("john@example.com", "dd01", 4, NOW);
        entityManager.flush();

        List<DashboardAccessEntity> recents = recentRepository.findLatestPerDashboard("jane@example.com", NOW.minusDays(90), 10);

        assertThat(recents).extracting(DashboardAccessEntity::getContextKey, DashboardAccessEntity::getDashboardId)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("dd01", 1), org.assertj.core.groups.Tuple.tuple("dd02", 1),
                        org.assertj.core.groups.Tuple.tuple("dd01", 2));
        assertThat(recentRepository.findLatestPerDashboard("jane@example.com", NOW.minusDays(90), 2)).hasSize(2);
    }

    @Test
    void recentItems_upsertMovesTheItemToTheTop_pruneKeepsTheNewest_andClearDeletesThem() {
        UUID userId = user.getId();
        recentItemRepository.upsert(UUID.randomUUID(), userId, "DATA_MART", "dd01", "dd01", "Data mart", NOW.minusHours(3), "jane");
        recentItemRepository.upsert(UUID.randomUUID(), userId, "LINEAGE", "dd01", "project-a", "Project A", NOW.minusHours(2), "jane");
        recentItemRepository.upsert(UUID.randomUUID(), userId, "DOCUMENTATION", "dd01", "dd01", "Docs", NOW.minusHours(1), "jane");
        recentItemRepository.upsert(UUID.randomUUID(), userId, "DATA_MART", "dd01", "dd01", "Data mart renamed", NOW, "jane");
        entityManager.clear();

        List<HomescreenRecentItemEntity> all = recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(userId, NOW.minusDays(90));
        assertThat(all).extracting(HomescreenRecentItemEntity::getItemType)
                .containsExactly(FavouriteItemType.DATA_MART, FavouriteItemType.DOCUMENTATION, FavouriteItemType.LINEAGE);
        assertThat(all.get(0).getTitle()).isEqualTo("Data mart renamed");
        assertThat(recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(userId, NOW.minusMinutes(90))).hasSize(2);

        recentItemRepository.deleteAllButNewest(userId, 2);
        entityManager.clear();
        assertThat(recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(userId, NOW.minusDays(90)))
                .extracting(HomescreenRecentItemEntity::getItemType).containsExactly(FavouriteItemType.DATA_MART, FavouriteItemType.DOCUMENTATION);

        assertThatThrownBy(() -> recentItemRepository.upsert(UUID.randomUUID(), userId, "DASHBOARD", "dd01", "5", "x", NOW, "jane"))
                .as("dashboards come from the access log").isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void recentItems_clear_deletesOnlyTheUsersRows() {
        UserEntity other = persistUser("john@example.com");
        recentItemRepository.upsert(UUID.randomUUID(), user.getId(), "DATA_MART", "dd01", "dd01", "Data mart", NOW, "jane");
        recentItemRepository.upsert(UUID.randomUUID(), other.getId(), "DATA_MART", "dd01", "dd01", "Data mart", NOW, "john");

        recentItemRepository.deleteAllByUserId(user.getId());
        entityManager.clear();

        assertThat(recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(user.getId(), NOW.minusDays(1))).isEmpty();
        assertThat(recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(other.getId(), NOW.minusDays(1))).hasSize(1);
    }

    private HomescreenLayoutEntity layout(UUID userId, String json) {
        HomescreenLayoutEntity entity = new HomescreenLayoutEntity();
        entity.setUserId(userId);
        entity.setSchemaVersion(1);
        entity.setLayout(json);
        entity.setSettings("{}");
        return entity;
    }

    private HomescreenFavouriteEntity favourite(FavouriteItemType type, String instance, String refId) {
        HomescreenFavouriteEntity entity = new HomescreenFavouriteEntity();
        entity.setUserId(user.getId());
        entity.setItemType(type);
        entity.setContextKey("dd01");
        entity.setInstanceName(instance);
        entity.setRefId(refId);
        entity.setPosition(0);
        return entity;
    }

    private void persistAccess(String username, String contextKey, int dashboardId, OffsetDateTime dttm) {
        DashboardAccessEntity entity = new DashboardAccessEntity();
        entity.setUsername(username);
        entity.setUserId(1);
        entity.setUserFullname("Jane Doe");
        entity.setContextKey(contextKey);
        entity.setDashboardId(dashboardId);
        entity.setDashboardTitle("Dashboard " + dashboardId);
        entity.setDashboardSlug("dashboard-" + dashboardId);
        entity.setDttm(dttm);
        entityManager.persist(entity);
    }

    private void persistDataDomain(String contextKey) {
        HdContextEntity context = new HdContextEntity();
        context.setContextKey(contextKey);
        context.setName("Domain " + contextKey);
        context.setType(HdContextType.DATA_DOMAIN);
        entityManager.persist(context);
    }

    private UserEntity persistUser(String email) {
        UserEntity entity = new UserEntity();
        entity.setId(UUID.randomUUID());
        entity.setEmail(email);
        entity.setUsername(email);
        entity.setEnabled(true);
        entityManager.persist(entity);
        entityManager.flush();
        return entity;
    }
}
