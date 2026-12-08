//! Times. eslogger writes them as `2026-12-08T12:08:54.002351851Z` (UTC, up
//! to nanoseconds); comet keeps nanoseconds since 1970 inside and prints
//! milliseconds in pictures.

pub const NS_PER_MS: i64 = 1_000_000;
pub const NS_PER_S: i64 = 1_000_000_000;

/// `2026-12-08T12:08:54.002351851Z` (or with `+05:30` for Z) as nanoseconds
/// since 1970. None when it isn't such a time.
pub fn parse_iso(s: &str) -> Option<i64> {
    let b = s.as_bytes();
    if b.len() < 20 || b[4] != b'-' || b[7] != b'-' || (b[10] != b'T' && b[10] != b' ') || b[13] != b':' || b[16] != b':' {
        return None;
    }
    let num = |from: usize, to: usize| -> Option<i64> {
        let mut n = 0i64;
        for &c in &b[from..to] {
            if !c.is_ascii_digit() {
                return None;
            }
            n = n * 10 + (c - b'0') as i64;
        }
        Some(n)
    };
    let (y, mo, d) = (num(0, 4)?, num(5, 7)?, num(8, 10)?);
    let (h, mi, sec) = (num(11, 13)?, num(14, 16)?, num(17, 19)?);
    if !(1..=12).contains(&mo) || !(1..=31).contains(&d) || h > 23 || mi > 59 || sec > 60 {
        return None;
    }
    let mut i = 19;
    let mut frac = 0i64;
    if b.get(i) == Some(&b'.') {
        i += 1;
        let mut digits = 0;
        while i < b.len() && b[i].is_ascii_digit() {
            if digits < 9 {
                frac = frac * 10 + (b[i] - b'0') as i64;
                digits += 1;
            }
            i += 1;
        }
        if digits == 0 {
            return None;
        }
        for _ in digits..9 {
            frac *= 10;
        }
    }
    let offset = match b.get(i) {
        Some(b'Z') if i + 1 == b.len() => 0,
        Some(&sign @ (b'+' | b'-')) if i + 6 == b.len() && b[i + 3] == b':' => {
            let m = num(i + 1, i + 3)? * 3600 + num(i + 4, i + 6)? * 60;
            if sign == b'+' {
                m
            } else {
                -m
            }
        }
        _ => return None,
    };
    let days = days_from_civil(y, mo as u32, d as u32);
    let secs = days * 86_400 + h * 3600 + mi * 60 + sec - offset;
    Some(secs * NS_PER_S + frac)
}

/// Days since 1970-01-01 (Howard Hinnant's days_from_civil).
fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m as i64 + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Milliseconds since 1970 as `2026-12-08T12:09:00.919Z`.
pub fn fmt_ms(ms: i64) -> String {
    let (days, rest) = (ms.div_euclid(86_400_000), ms.rem_euclid(86_400_000));
    let (y, m, d) = civil_from_days(days);
    let (h, mi, s, milli) = (rest / 3_600_000, rest / 60_000 % 60, rest / 1000 % 60, rest % 1000);
    format!("{y:04}-{m:02}-{d:02}T{h:02}:{mi:02}:{s:02}.{milli:03}Z")
}

pub fn ms(ns: i64) -> i64 {
    ns.div_euclid(NS_PER_MS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_eslogger_times() {
        // 2026-12-08T12:08:54Z, checked with `date -u -j -f`.
        let t = parse_iso("2026-12-08T12:08:54.002351851Z").unwrap();
        assert_eq!(t / NS_PER_S, 1_796_731_734);
        assert_eq!(t % NS_PER_S, 2_351_851);
        // A process's start time has microseconds.
        assert_eq!(parse_iso("2026-12-08T12:08:54.001511Z").unwrap() % NS_PER_S, 1_511_000);
        assert_eq!(parse_iso("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_iso("2026-12-08T17:38:54+05:30").unwrap() / NS_PER_S, 1_796_731_734);
        assert_eq!(parse_iso("2000-02-29T00:00:00Z").unwrap() / NS_PER_S, 951_782_400);
    }

    #[test]
    fn refuses_what_isnt_a_time() {
        for bad in ["", "2026-12-08", "2026-12-08T12:08:54", "2026-13-08T12:08:54Z", "2026-12-08T12:08:54.Z", "x026-12-08T12:08:54Z"] {
            assert_eq!(parse_iso(bad), None, "{bad}");
        }
    }

    #[test]
    fn prints_milliseconds_back() {
        let t = parse_iso("2026-12-08T12:09:00.919869916Z").unwrap();
        assert_eq!(fmt_ms(ms(t)), "2026-12-08T12:09:00.919Z");
        assert_eq!(fmt_ms(0), "1970-01-01T00:00:00.000Z");
    }
}
