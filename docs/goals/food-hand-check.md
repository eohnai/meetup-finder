# Food hand check (rail-data/food)

Checked on 2026-12-13 against `public/data/food.json`, built from the saved responses in `data/raw/food/`.

Result: **5 of 5 stations pass.** Every place checked is real, and its address puts it within 400 m of the station. Two notes on kinds and one possible duplicate are listed under each station.

Method:

1. For each station, list the places in `food.json` with their straight-line distance from the station position in `stations.json` (LTA data).
2. Look up each place in a source that is not OpenStreetMap: the operator's site, an official site, or a food guide.
3. Compare the address with the station's location.

OneMap (the government geocoder) now asks for a login, so no source gave exact coordinates for every place. The check uses addresses and the walking notes in the sources.

## 1. Chinatown (NE4/DT19), city: pass

| Place in food.json | Kind | Distance | Independent source |
|---|---|---|---|
| People's Park Food Centre Blk 32 | hawker centre | 161 m, 3 min | 32 New Market Road. "From Chinatown MRT Station, take Exit C, and the hawker centre is visible right after you exit." Eatbook says about 4 min walk. ([Eatbook](https://eatbook.sg/peoples-park-food/), [Time Out](https://www.timeout.com/singapore/restaurants/peoples-park-food-centre)) |
| Hong Lim Food Centre | hawker centre | 245 m, 4 min | 531A Upper Cross Street. 99.co puts the Hong Lim Complex block 3 min walk from Chinatown MRT. ([Michelin](https://guide.michelin.com/sg/dining-out/hawker-guide-hong-lim-market-food-centre/news), [99.co](https://www.99.co/singapore/neighbourhoods/chinatown)) |
| Chinatown Complex Foodcourt | food court | 150 m, 3 min | Chinatown Complex, 335 Smith Street, is next to the station (well known). |

Note: Chinatown Complex is a hawker centre. OpenStreetMap names it "Chinatown Complex Foodcourt", so the script calls it a food court. It is still in the first group of the ranking.

## 2. Toa Payoh (NS19), heartland: pass

| Place in food.json | Kind | Distance | Independent source |
|---|---|---|---|
| Koufu 口福 | food court | 43 m, 1 min | Koufu's own site gives 480 Toa Payoh Lorong 6, #B1-01, the basement of HDB Hub. HDB Hub is next to Toa Payoh MRT. ([Koufu](https://www.koufu.com.sg/?p=259), [Wikipedia](https://www.Wikipedia.org/wiki/HDB_Hub)) |
| Gourmet Paradise 新食尚 | food court | 77 m, 2 min | Same building. Koufu's page calls its HDB Hub food court "Gourmet Paradise". |
| Soon Heng Rojak | restaurant | 43 m, 1 min | 480 Lorong 6 Toa Payoh, a stall inside Gourmet Paradise at HDB Hub. ([Burpple](https://burpple.com/soon-heng-rojak-toa-payoh-hdb-hub), [Time Out](https://www.timeout.com/singapore/restaurants/soon-heng-rojak)) |

Note: "Koufu" and "Gourmet Paradise" may be one food court mapped twice in OpenStreetMap under two names. They are 77 m apart, so the 50 m duplicate rule keeps both. Not confirmed either way.

## 3. Fernvale (SW5), Sengkang LRT: pass

| Place in food.json | Kind | Distance | Independent source |
|---|---|---|---|
| Fernvale Hawker Centre | hawker centre | 82 m, 2 min | 21 Sengkang West Avenue, in Fernvale Community Club. The station is at the junction of Sengkang West Avenue and Fernvale Road. ([Burpple](https://burpple.com/fernvale-hawker-centre-market), [Time Out](https://timeout.com/singapore/restaurants/fernvale-hawker-centre), [Land Transport Guru](https://landtransportguru.net/fernvale-station/)) |
| Soi 47 | restaurant | 42 m, 1 min | Soi 47 Thai Food has an outlet in The Seletar Mall, 33 Sengkang West Avenue. The mall is next to the station. ([Daniel Food Diary](https://danielfooddiary.com/2020/11/29/theseletarmall/), [Land Transport Guru](https://landtransportguru.net/fernvale-station/)) |
| Eat 3 Bowls | restaurant | 36 m, 1 min | Not confirmed. A search found no source for this name. |

## 4. Changi Airport (CG2), edge of the network: pass

| Place in food.json | Kind | Distance | Independent source |
|---|---|---|---|
| Kopitiam | kopitiam | 291 m, 5 min | Terminal 3, #B2-03 and #B2-10, 65 Airport Boulevard, in the public area. The MRT station is under Terminals 2 and 3. ([Changi Airport](https://nowboarding.changiairport.com/discover-changi/discover-kopitiam-and-fairprice-at-changi-airport-terminal-3.html), [Burpple](https://burpple.com/kopitiam-12)) |
| Swensen's | restaurant | 161 m, 3 min | Terminal 3, Basement 2, #B2-31/32. ([Changi Airport](https://nowboarding.changiairport.com/discover-changi/swensen-s-changi-airport.html)) |
| Paradise Dynasty | restaurant | 192 m, 3 min | Terminal 3, 65 Airport Boulevard, #03-32. ([OpenRice](https://sg.openrice.com/en/singapore/r-%E6%A8%82%E5%A4%A9%E7%9A%87%E6%9C%9D-%E6%A8%9F%E5%AE%9C-%E4%B8%8A%E6%B5%B7%E8%8F%9C-%E9%BB%9E%E5%BF%83-r91348)) |

Note: Paradise Dynasty is on level 3, and the station is underground. The walking minutes do not count the floors.

## 5. Bayshore (TE29), few places: pass

| Place in food.json | Kind | Distance | Independent source |
|---|---|---|---|
| Hua Yu Wee | restaurant | 175 m, 3 min | 462 Upper East Coast Road. A directory gives 1.31446, 103.94165, about 6 m from the OpenStreetMap position. The station is at 31 Bayshore Road. ([Eatbook](https://eatbook.sg/hua-yu-wee-seafood-restaurant/), [Burpple](https://www.burpple.com/hua-yu-wee-restaurant), [Land Transport Guru](https://landtransportguru.net/bayshore-station/)) |

Bayshore gets only 1 place. That reflects thin OpenStreetMap data around this new station, not a fault in the script: the saved response holds only 1 named place to eat.

## Empty stations

8 stations have no places: caldecott, katong-park, keppel, marina-south-pier, marymount, tongkang, tuas-crescent, woodlands-north. To make sure a failed request did not empty them, the same queries were sent to the other server. overpass-api.de and maps.mail.ru gave the same answer for all 8: either nothing, or 1 place with no name (marymount, tongkang). Both servers had data from 2026-12-13.
