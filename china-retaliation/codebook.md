# China retaliation dataset: codebook

**Draft, unverified.** A human reader has not yet checked the translations, and the checks so far
cannot rule out an error in up to three rows in ten.

Matthew Eitel. Updated December 28, 2026.

The dataset records moves the Chinese government has made against foreign countries, companies, and
people since October 7, 2022, the day Washington issued its first broad controls on advanced chips
and chipmaking tools for China. It also records the foreign actions those moves may answer. Its
tables are saved as UTF-8 CSV files:

- `measures.csv`: each official move China made, such as an export ban, a sanction on a foreign
  company, or an extra tariff. The tables call each move a "measure".
- `triggers.csv`: each US, allied, or other foreign action that a Chinese move might answer, such as
  a US export rule or an EU sanctions package. The tables call each action a "trigger".
- `links.csv`: each link between a Chinese move and a foreign action, with the evidence for it.
- `export-volumes.csv`: how far China's exports of 14 materials fell after it announced controls.
  Data from Sinolytics Research, used with permission.

This version runs to December 20, 2026.

## What counts as a measure

A measure is a Chinese government act with legal effect that restricts, penalizes, or burdens a
foreign state, a foreign firm or person, or trade in a good or technology. Statements are not
measures; they are recorded on the trigger table.

In: export-control list and watch-list notices; Unreliable Entity List notices; commodity and
technology export controls; countermeasures under the Anti-Foreign Sanctions Law;
anti-extraterritoriality orders; retaliatory or additional tariffs; new trade-remedy and
anti-discrimination investigations against goods of a named country; antitrust, cybersecurity, and
market cases against named foreign firms; port fees aimed at a country's ships; procurement bars;
import bans aimed at a named country.

Out: routine license catalogs, annual quotas, tariff schedules for all countries, measures that
ease trade (recorded only as the outcome of an earlier measure), expiry and interim reviews of
duties older than the window, and domestic legal groundwork with no foreign target.

## measures.csv, one row per Chinese measure

| Field | Meaning |
| --- | --- |
| measure_id | Stable id, M-0001 onward. Mostly in date order; M-0135 to M-0141 were added later. |
| measure_date | Date on the issuing page. |
| effective_date | Date the measure takes effect, from its own text. |
| issuing_body | MOFCOM (Commerce), MFA (Foreign Affairs), MOJ (Justice), Tariff Commission, CAC (Cyberspace Administration), SAMR (market regulator), MOT (Transport), MOF (Finance), other. |
| instrument | The document's own number, in Chinese. |
| measure_type | export control list, watch list, unreliable entity list, commodity export control, countermeasure, anti-extraterritoriality, tariff, trade remedy, anti-discrimination investigation, regulatory case, port fee, procurement, import ban, other. |
| measure_en | One-line English description. |
| target_country | The country whose state, firms, or goods are named or meant, or "global". |
| targets_named | Named firms or persons, short form. |
| target, scope | Who is aimed at (rule-writer, aligned ally, named firm, third country, global) and how wide (firm, sector, commodity, economy-wide). |
| who_hit | government; firm for obeying (a firm that carried out or helped a foreign government's act, such as an arms sale to Taiwan); firm as proxy (a firm hit to answer its government); firm for own conduct (the text cites the firm's own products or behavior); global. |
| retransfer_ban | Export blacklistings only. Yes if the announcement also bans people and organizations outside China from passing on Chinese goods with military uses to the listed organizations. |
| stated_ground_class | What the measure's own text gives as its reason. Political-security: Taiwan arms sales, visits, or remarks, a leader's remarks, military or human-rights acts. Economic-security: export controls, listings, sanctions, investment screening, chips. Trade: tariffs, dumping, subsidies. None stated. |
| stated_ground | A short English summary of the reason the measure gives. Some entries add a note. |
| source_url | The Chinese government page itself. |
| quote_zh, quote_en | The sentence that states the measure or its ground, copied by script from the page, and an English translation. |
| outcome | Status on the cut-off: in force, pending, suspended, reversed, traded, expired, open (an investigation not yet concluded). A measure stays "in force" when only one clause was suspended. "Traded" needs an official text tying the lift to a move by the other side. |
| outcome_date, outcome_source | Date and page of the act that set the outcome. |

## triggers.csv, one row per foreign act

For economic-security acts, groups A, A2, B, and D and the tariff rows of group C aim to be complete:
every US Entity List rule adding Chinese entities, other US chip rules, Japanese and Dutch chip-tool
controls, allied Russia-sanctions packages that listed Chinese firms, and tariff decisions aimed at
Chinese goods. The rest of group C, other sanctions and other acts, is partial. Political-security acts
(class P) appear only where a Chinese measure's text names them, so they cannot show China
ignoring a political act and never enter the rates.

| Field | Meaning |
| --- | --- |
| trigger_id | Stable id. |
| trigger_class | economic-security or political-security. |
| census_group | A: US Entity List and chip export-control rules (in the rates). A2: other US chip rules. B: Japanese and Dutch chip-tool and end-user controls (in the rates, except B11, a reported Japanese rule that rests on one social media post and is unverified). C: tariffs, sanctions, and other named acts. D: allied Russia-sanctions packages listing Chinese firms. P: political. |
| trigger_date, trigger_country, trigger_type, trigger, trigger_source | The act, its date, its author, and its primary source. |
| statement_date, statement_source, statement_quote, statement_quote_en | China's first official statement on it. |
| response_level | Strongest response: measure, statement, or none found. |
| links_n, links_best_type, links_first_measure, links_first_lag_days | Summary of its rows in links.csv. |
| (tariff rows) | Group C, type tariff: decisions by the United States, the EU, the UK, Canada, Japan, Australia, South Korea, Mexico, Turkey, New Zealand, Norway, or Switzerland that raise or formally propose to raise tariffs on Chinese goods. Out: cases opened on an industry petition, tariffs on a product from all countries, cuts and extensions, and threats that no order carried out. |
| other fields | Per-trigger summary fields from the first collection pass, kept for audit. |

## links.csv, one row per trigger and measure pair

| link_type | Meaning |
| --- | --- |
| named | The measure's own text names the foreign act. |
| class named | The measure's text names a class of acts that includes it (for example US chip rules listed by month). |
| mentioned | A separate official text, such as a same-day spokesperson answer, ties the measure to the act. |
| same day | The measure's text names no foreign act, but another Chinese measure issued the same day names this one. Eight measures. |
| timing only | The measure came between 7 days before and 30 days after the act, and no text states a link. Measures that cite a firm's own conduct take no timing link. |

lag_days is the measure date minus the trigger date. A measure with no trigger keeps its row on
measures.csv and has no link row.

## export-volumes.csv, one row per material

Source: Sinolytics, "China's Export Controls in the Era of Great Power Politics," August 6, 2026, page
14, by weight, apparently from China Customs data (the slide names no source; others in the report do). Sinolytics gave permission to use the data with credit; ask the
firm before reusing it. We read the values off the lines of its charts. Sinolytics sets 100 at the last month before
the announcement. The figures appear to be three-month averages, so 100 is probably the average of the
three months ending then. Averaged that way, published customs figures for magnets match in all ten
months we could compare. The last figure is for about April
2026. We have not checked the other materials month by month, apart from
antimony in late 2024, which follows the same path, and graphite, which matches UN trade data for six
months and then differs by up to eight points through December 2024.

| Field | Meaning |
| --- | --- |
| material | The metal, mineral, or product. |
| measure_id | The Chinese order that controls it. |
| control_announced | Date of that order. |
| lowest_index | Lowest level after the announcement, 100 being the level before it. |
| latest_index | Level at the end of the series. |
| source | Where the figure comes from. |

## How it was checked

In the final round, independent checkers reopened 20 rows chosen at random from measures.csv and 20
from triggers.csv, with their links and sources: 18 of 20 were right in each. The census was also tested against Global Trade Alert, an
independent monitor of trade policy: it holds 109 of the 115 Chinese moves (94.8 percent) that
Global Trade Alert records for the same period with a published government text behind them. No check found a source or quotation that does not exist. The
English translations are machine translations, checked by a second model; a human reader has not
yet checked them. Quote the Chinese for anything that turns on wording.
