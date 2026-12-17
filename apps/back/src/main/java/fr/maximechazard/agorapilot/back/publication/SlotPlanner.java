package fr.maximechazard.agorapilot.back.publication;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * Répartit uniformément des diffusions dans une fenêtre horaire.
 * <p>
 * La fenêtre est découpée en autant de parts égales que de diffusions, et
 * chacune tombe au milieu de sa part : l'écart entre deux posts est ainsi le plus
 * grand possible, et aucune ne sort de la fenêtre quel que soit leur nombre.
 * Sur 15:00–22:00, une diffusion part à 18:30, deux à 16:45 et 20:15.
 * <p>
 * Les horaires sont arrondis aux 5 minutes, pour rester lisibles dans le
 * calendrier.
 * <p>
 * Les diffusions qui ne bougent pas (heure fixe, déjà publiées, imminentes)
 * peuvent être tenues à distance : {@link #plan(LocalDateTime, LocalDateTime, int, Collection, Duration)}
 * retire de la fenêtre une marge autour de chacune, puis répartit de la même
 * façon dans le temps qui reste, comme si les morceaux libres étaient mis bout
 * à bout. Une heure fixe à 17:30 avec 30 minutes de marge laisse ainsi libres
 * 15:00–17:00 et 18:00–22:00.
 */
public final class SlotPlanner {

    static final Duration GRANULARITY = Duration.ofMinutes(5);

    private SlotPlanner() {
    }

    /**
     * @param start début de la fenêtre, inclus
     * @param end   fin de la fenêtre, strictement après {@code start}
     * @param count nombre de diffusions à placer
     * @return {@code count} horaires croissants, compris dans {@code [start, end]}
     */
    public static List<LocalDateTime> plan(LocalDateTime start, LocalDateTime end, int count) {
        if (!start.isBefore(end)) {
            throw new IllegalArgumentException("Window start " + start + " must be before its end " + end + ".");
        }

        long span = Duration.between(start, end).toSeconds();
        List<LocalDateTime> slots = new ArrayList<>(count);

        for (int i = 0; i < count; i++) {
            long offset = Math.round((i + 0.5) * span / count);
            LocalDateTime slot = roundToGranularity(start.plusSeconds(offset));
            slots.add(clamp(slot, start, end));
        }

        return slots;
    }

    /**
     * Comme {@link #plan(LocalDateTime, LocalDateTime, int)}, en tenant chaque
     * horaire de {@code fixed} à au moins {@code gap} des créneaux attribués.
     * <p>
     * Si les marges ne laissent aucun temps libre dans la fenêtre, la répartition
     * se fait sur la fenêtre entière, comme sans marge : mieux vaut deux posts
     * rapprochés qu'une diffusion qu'on ne sait pas placer.
     *
     * @param fixed horaires qui ne bougent pas, dans la fenêtre ou non
     * @param gap   écart minimal entre l'un d'eux et un créneau attribué
     */
    public static List<LocalDateTime> plan(LocalDateTime start, LocalDateTime end, int count,
                                           Collection<LocalDateTime> fixed, Duration gap) {
        if (!start.isBefore(end)) {
            throw new IllegalArgumentException("Window start " + start + " must be before its end " + end + ".");
        }

        List<Segment> free = freeSegments(start, end, fixed, gap);
        long total = free.stream().mapToLong(Segment::seconds).sum();

        if (total == 0) {
            return plan(start, end, count);
        }

        List<LocalDateTime> slots = new ArrayList<>(count);

        for (int i = 0; i < count; i++) {
            // Position sur les morceaux libres mis bout à bout, puis ramenée à
            // l'horaire réel du morceau où elle tombe.
            long offset = Math.round((i + 0.5) * total / count);
            Segment segment = free.getLast();
            for (Segment candidate : free) {
                if (offset <= candidate.seconds()) {
                    segment = candidate;
                    break;
                }
                offset -= candidate.seconds();
            }
            LocalDateTime slot = roundToGranularity(segment.start().plusSeconds(Math.min(offset, segment.seconds())));
            slots.add(clamp(slot, segment.start(), segment.end()));
        }

        return slots;
    }

    /**
     * La fenêtre privée de {@code [f - gap, f + gap]} pour chaque horaire fixe,
     * chaque morceau restant réduit aux multiples de {@link #GRANULARITY} : un
     * créneau arrondi ne peut ainsi jamais retomber dans une marge.
     */
    private static List<Segment> freeSegments(LocalDateTime start, LocalDateTime end,
                                              Collection<LocalDateTime> fixed, Duration gap) {
        List<Segment> free = new ArrayList<>(List.of(new Segment(start, end)));

        for (LocalDateTime point : fixed.stream().sorted().toList()) {
            LocalDateTime from = point.minus(gap);
            LocalDateTime to = point.plus(gap);
            List<Segment> next = new ArrayList<>();
            for (Segment segment : free) {
                if (!to.isAfter(segment.start()) || !from.isBefore(segment.end())) {
                    next.add(segment);
                    continue;
                }
                if (from.isAfter(segment.start())) {
                    next.add(new Segment(segment.start(), from));
                }
                if (to.isBefore(segment.end())) {
                    next.add(new Segment(to, segment.end()));
                }
            }
            free = next;
        }

        return free.stream()
                .map(segment -> new Segment(ceilToGranularity(segment.start()), floorToGranularity(segment.end())))
                .filter(segment -> segment.start().isBefore(segment.end()))
                .toList();
    }

    private record Segment(LocalDateTime start, LocalDateTime end) {
        long seconds() {
            return Duration.between(start, end).toSeconds();
        }
    }

    /** Arrondi au multiple de {@link #GRANULARITY} inférieur ou égal. */
    static LocalDateTime floorToGranularity(LocalDateTime instant) {
        long step = GRANULARITY.toSeconds();
        long secondOfDay = instant.toLocalTime().toSecondOfDay();
        return instant.toLocalDate().atStartOfDay().plusSeconds(secondOfDay / step * step);
    }

    /** Arrondi au multiple de {@link #GRANULARITY} le plus proche. */
    static LocalDateTime roundToGranularity(LocalDateTime instant) {
        long step = GRANULARITY.toSeconds();
        long secondOfDay = instant.toLocalTime().toSecondOfDay();
        long rounded = Math.round((double) secondOfDay / step) * step;
        return instant.toLocalDate().atStartOfDay().plusSeconds(rounded);
    }

    /** Arrondi au multiple de {@link #GRANULARITY} supérieur ou égal. */
    static LocalDateTime ceilToGranularity(LocalDateTime instant) {
        long step = GRANULARITY.toSeconds();
        long secondOfDay = instant.toLocalTime().toSecondOfDay();
        long ceiled = (secondOfDay + step - 1) / step * step;
        return instant.toLocalDate().atStartOfDay().plusSeconds(ceiled);
    }

    private static LocalDateTime clamp(LocalDateTime slot, LocalDateTime start, LocalDateTime end) {
        if (slot.isBefore(start)) {
            return start;
        }
        return slot.isAfter(end) ? end : slot;
    }
}
