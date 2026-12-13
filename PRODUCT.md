# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + TypeScript + Leaflet, built as static files and hosted on GitHub Pages. There is no server: station data, the network and food places ship as JSON files, and the meeting-station search runs in the browser. Map tiles come from OneMap's Night style. Chosen with the user on 2026-12-13.

## Users

The owner and their friends in Singapore. A group wants to meet up and asks "where?". One person enters everyone's starting MRT/LRT station and sends the result to the group chat as a link. Used equally on phones (from a group chat link) and on desktop.

## Product Purpose

Find the fairest MRT/LRT station for a group to meet at. Each friend is a name plus the station they start from. The site estimates each friend's train time to every station and suggests the best ones, with each friend's route and minutes, and places to eat near the station. Success: the group picks a station quickly and nobody feels they travel much more than the others. Built for fun, not as a business.

## Positioning

Singapore MRT/LRT only. Fairness is measured in estimated train minutes from each friend's starting station (ride time from LTA's published train timetable, plus 5 minutes for each change of line). Walking time is not counted. Default rule is minimax (the longest trip is as short as possible). When stations are within 3 minutes on the longest trip, the one where everyone arrives closest together wins. Minisum (the smallest total travel) is the alternative.

## Operating Context

- Links get shared in group chats (WhatsApp, Telegram).
- 2 to 6 friends per search.
- Results lead with the map: starting stations, the meeting station, and each friend's route along the real tracks, together with everyone's minutes. Places to eat sit below the map.

## Capabilities and Constraints

- MRT and LRT only. No buses, no walking time.
- Input: a name and a starting station per friend, picked by station name or code. No postal codes or addresses.
- Station data and ride minutes come from LTA DataMall. Ride minutes come from its GTFS train timetable, read once at build time. Waiting for a train is not counted, so the minutes are estimates, not exact trip times.
- Routes follow real track shapes from OpenStreetMap.
- Places to eat come from OpenStreetMap, collected once per station at build time.
- Top 3 stations shown. Minimax by default, with closest arrival as the tie-break; minisum as a switch. Results show how close together everyone arrives.
- Share by link: names and station codes in the URL. No rooms, no accounts.
- No road or driving mode.

## Evidence on Hand

No users, data, or testimonials. Station travel times are estimates and must be labelled as such ("about 34 min").

## Product Principles

- Fair first: show every friend's minutes side by side so the trade-off is visible.
- Honest estimates: say "about", never claim timetable accuracy.
- Zero friction: no sign-up, no server. A link is enough to share.
- Singapore-native: use MRT line names, codes and colours people already know.
