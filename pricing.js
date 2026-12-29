/* ============================================================
   CLPPS PRICING — single source of truth.
   Loaded by the public quote wizard (index.html) and the staff
   office phone-quote page. Change numbers HERE only.

   Recurring:   weekly = base[dogs] × ZIP multiplier
                every other week = base[dogs] × ZIP multiplier × 0.82
                  (the 2-8 September 2026 rule, brought back on
                   9 November 2026 at Corey's request; it was weekly + $10
                   in between)
                twice a week = the weekly price × 1.80 (double, less 10%)
                all rounded to the nearest whole dollar, and no recurring
                plan is ever quoted below the monthly minimum
   Initial clean: $40 on a recurring customer's first invoice. The waiver
                promotion ended 2026-11-19 - see waiveInitialClean below.
   One-time:    $75 for the first 30 minutes, +$20 per extra 15 minutes.
                ZIP multiplier NOT applied.
   Unlisted ZIP (inside the service area): priced as Value

   Monthly (one visit a month) was RETIRED on 8 Sep 2026 and is no longer
   sold. clppsQuote() returns a manual quote for it so an old link or an
   old record can never silently price itself.
   ============================================================ */

var CLPPS_PRICING = {
  base: { 1: 85, 2: 91, 3: 97, 4: 103 },     // weekly, $/month, Standard tier
  /* Two price levels only, from 29 Dec 2026 (Jesse: "We are only going to do
     standard and premium pricing only. So anything that was below standard
     will now become standard"). Value (x0.90) and Core (x0.95) are gone:
     every ZIP that carried one is Standard below. This is for NEW quotes;
     a quote already given and what a customer already pays are held
     until 2028, and both live on the lead, not here. The older comments
     in the ZIP table still say Value and Core where they explain why a
     ZIP sat where it did. */
  /* Premium added the same day, on Jesse's go: 63011 Ballwin ($124k, a hair
     under the $125k line, as Sunset Hills is), 63105 Clayton ($116k, high
     house values), 63073 St. Albans (gated, and a long drive), 63025
     Eureka (~$110k, far out) and 63368 O'Fallon / Dardenne Prairie (it sits
     between 63367 and 63304, both Premium). New quotes only. */
  tiers: { Standard: 1.00, Premium: 1.10 },
  eowFactor: 0.82,           // every other week = base × ZIP tier × 0.82 (under weekly again)
  twiceWeeklyFactor: 1.80,   // weekly x2, less the 10% multi-visit discount
  minRecurring: 72,     // the cheapest price anywhere; nothing should reach it now, but it holds the line
  roundTwiceWeekly: true,    // false = keep the exact cents (e.g. $163.80)
  onetime: 75,          // first 30 minutes, any dog count, no ZIP multiplier. Reset below from onetimeSteps: read it, never set it here
  /* Jesse, 26 Dec 2026: "For 2027 … one time clean ups will now start at $100
     for residential … make it start on Monday … yes $20 for each extra 15."
     Each step takes over on its date (Central time). Add a line to move it. */
  onetimeSteps: [ { from: '2026-12-28', price: 100 } ],
  onetimeMinutes: 30,   // what the starting price covers
  onetimeBlock: 15,     // each additional block, in minutes
  onetimeBlockPrice: 20,
  initialClean: 40,     // one-time, first invoice, recurring customers only
  /* PROMOTION (ended 2026-11-19, Jesse: "we're going to start charging
     initial fees again"): set waiveInitialClean to true to waive the fee for
     new recurring customers. While it is false the $40 is charged
     everywhere - the wizard, the phone quote and the emailed quote. Leads
     taken while it is on are stamped [IC:w], so the revenue figures already
     know not to count a fee that was never charged. waiveInitialFrom is the
     day it started, used to compare sign-ups before and after. */
  waiveInitialClean: false,
  waiveInitialFrom: '2026-09-09',
  deodorize: 15,        // per treatment
  /* LITTER BOX EXCHANGE (added 23 Dec 2026, from Corey's "Cat Pan Cleaning:
     Process and Preliminary Pricing"). We own the pans, supply liners and
     house litter, and swap clean pans for used ones on the porch. Priced
     per visit: the first pan, plus each extra pan. Its own schedule, weekly
     or every other week, whatever the yard plan is; it can also be bought
     with no yard service at all. A month is 4.33 weekly visits or 2.17
     every-other-week visits, rounded to the dollar. No setup fee. */
  litter: {
    weekly:   { first: 20, extra: 10, visits: 4.33 },
    biweekly: { first: 25, extra: 10, visits: 2.17 },
    brand: 5,        // name-brand litter instead of the house litter, per visit
    missed: 10,      // pans not put out when the route arrives
    maxPans: 6       // more than this is a custom quote
  },
  /* Deodorize & sanitize is a warm-weather service: once it drops below
     about 50F people shut off their outdoor taps and it stops. That is a
     weather call, not a date, so the switch lives in the lead tracker
     (Deodorize season: ON/OFF) and the website reads it. This is only the
     answer when the website cannot reach the tracker's backend. */
  deoSeasonDefault: 'off',
  maxDogs: 4,           // 5+ is a custom quote
  /* COMMERCIAL: pet waste station service. Starting prices approved by
     ownership on 15 Dec 2026 and published on the site at Jesse's say-so
     (26 Dec). Per station, per visit; a month is 4.33 weekly visits or 2.17
     every-other-week visits. Common-area cleanup and station installation
     are quoted by hand after walking the property. */
  commercial: {
    station: { weekly: 12, biweekly: 20 },   // per station, per visit
    visits:  { weekly: 4.33, biweekly: 2.17 },
    minVisit: 60,        // a small property still pays for the stop
    bagRoll: 8,          // a roll of 200 bags, when we supply them
    bagsPerRoll: 200
  },
  /* Every price decision, dated, so the tracker can compare the quotes
     before and after it. Add a line here whenever a price or a tier moves;
     nothing else needs touching. */
  changes: [
    { date: '2026-09-08', what: 'Monthly (once-a-month) plan retired' },
    { date: '2026-09-09', what: '$40 initial clean waived for new recurring customers' },
    { date: '2026-11-19', what: '$40 initial clean charged again (waiver ended)' },
    { date: '2026-11-29', what: 'Crystal City (63019) moved from Core to Value' },
    { date: '2026-10-13', what: 'Franklin County towns moved to Value' },
    { date: '2026-10-21', what: 'Illinois priced off the table; 128 ZIPs placed in tiers' },
    { date: '2026-10-21', what: 'Lincoln County moved onto the income data (Troy to Standard)' },
    { date: '2026-12-28', what: 'One-time cleanups start at $100 (was $75); still $20 per extra 15 minutes' },
    { date: '2026-12-26', what: 'Commercial station service published: $12 a station weekly, $20 every other week, $60 a visit minimum' },
    { date: '2026-12-23', what: 'Litter box exchange added: $20 a visit weekly, $25 every other week, $10 each extra pan' },
    { date: '2026-11-09', what: 'Every other week back under weekly: base × tier × 0.82 (the 2-8 Sep prices), from weekly + $10' },
    { date: '2026-12-29', what: 'Two price levels only: every Value and Core ZIP is Standard, and an unlisted ZIP is Premium' },
    { date: '2026-12-29', what: 'Premium added: 63011 Ballwin, 63105 Clayton, 63073 St. Albans, 63025 Eureka, 63368 O\'Fallon / Dardenne Prairie' }
  ],
  zips: {
    '63376':'Standard','63301':'Standard','63303':'Standard','63304':'Premium',
    '63366':'Standard','63368':'Premium','63385':'Premium','63367':'Premium',
    '63017':'Premium','63011':'Premium','63021':'Standard','63031':'Standard',
    '63033':'Standard','63034':'Standard','62025':'Premium','62026':'Standard',
    '62034':'Standard','62062':'Standard','62294':'Premium','62234':'Standard',
    '62002':'Standard','62010':'Standard','62040':'Standard','62035':'Premium',
    '62095':'Standard','62249':'Premium','63010':'Standard','63028':'Standard','63383':'Standard',
    /* 63090 Washington, 63084 Union and 63069 Pacific were Standard. Jesse
       asked for the whole of Franklin County at Value, and these three are
       the only Franklin ZIPs that were not - the county's three towns, sat
       at Standard while every field around them was Value. The income
       figures agree with him: all three come in under the cheapest ZIP on
       our Standard list. Changing the tier only moves what NEW quotes say;
       anyone already on the books keeps the price they signed at. To put
       them back, change these three to 'Standard' - nothing else depends
       on it. */
    '63090':'Standard','63084':'Standard','63069':'Standard',
    /* 63304 and 63385 are Premium despite mid-range incomes ($114k,
       $112k). That is deliberate and Corey confirmed it: they are far-out
       territory, so Premium there is paying for the drive, not the
       postcode. 63379 Troy sat with them until Oct 2026, when Jesse asked
       for Lincoln County to follow the income data instead: Troy is
       $86,844, Standard. To put the drive premium back, make it 'Premium'. */
    '63379':'Standard','62220':'Standard','62269':'Standard','62236':'Premium',
    // Wildwood: 63038 and 63040 are Wildwood only; 63005 is shared with
    // Chesterfield, which is already Premium on 63017.
    '63038':'Premium','63040':'Premium','63005':'Premium',
    /* ---- West and central St. Louis County ----
       Set against median household income (ACS), calibrated to the line
       Corey's own picks already drew: 63017 Chesterfield is Premium at
       $127k, 63011 Ballwin is Standard at $124k. So Premium starts around
       $125k. Income is in the comment so the next person can check the
       reasoning instead of guessing at it. */
    '63141':'Premium',   // Creve Coeur          $133,851
    '63146':'Standard',  // Creve Coeur, west    $84,756 - NOT the same place
                         //                      as 63141; briefly Premium by
                         //                      mistake, it is the poorer half
    '63131':'Premium',   // Des Peres/Frontenac  $225,493 - richest in county
    '63124':'Premium',   // Ladue                $193,942
    '63122':'Premium',   // Kirkwood             $136,385
    '63127':'Premium',   // Sunset Hills         $122,663 - just under the line
                         //                      on income; Corey's call to
                         //                      price it up anyway

    /* ---- Filled in Sep 2026 against median household income ----
       These were all quoting Value simply because nobody had listed them,
       not because anyone decided they were cheap. Income beside each. */
    '63105':'Premium',  // Clayton              $116,439
    '63119':'Standard',  // Webster Groves       $106,183
    '63144':'Standard',  // Brentwood            $104,438
    '63126':'Standard',  // Crestwood            $98,852
    '63026':'Standard',  // Fenton               $97,553
    '63129':'Standard',  // Oakville             $94,888
    '63128':'Standard',  // South County         $92,359
    '63049':'Standard',  // High Ridge           $92,333
    '63043':'Standard',  // Maryland Heights     $91,509
    '63117':'Standard',  // Richmond Heights     $90,921
    '63132':'Standard',  // Olivette             $87,385
    '63130':'Standard',  // University City      $85,823

    /* ---- Franklin County ----
       Rural, long drives, low density. Value across the board, decided
       deliberately rather than by falling through the default.
       NOT 63005: the Post Office counts it as Franklin because it crosses
       the county line, but it is Chesterfield/Wildwood at $198,469 and
       stays Premium. Do not sweep it in with the rest of the county. */
    '63013':'Standard','63014':'Standard','63015':'Standard','63037':'Standard',
    '63039':'Standard','63041':'Standard','63055':'Standard','63056':'Standard',
    '63060':'Standard','63061':'Standard','63068':'Standard','63072':'Standard',
    '63073':'Premium','63077':'Standard','63079':'Standard','63080':'Standard',
    '63089':'Standard','63091':'Standard',

    /* ---- Filled in Oct 2026: every county we now get leads from ----
       Jesse: "make sure that we have all the zip codes and that they're
       all in the correct tiers by what that kind of area makes." Set
       against median household income (ACS, via zip-codes.com, Data
       Commons, incomebyzipcode.com) on the same line Corey's own picks
       drew: Premium from about $125k, Standard from about $85k, Core
       from about $65k, Value below. Two adjustments, both already in
       use above: the furthest-out St. Charles towns are Premium for the
       drive (as 63385 Wentzville-west and 63348 Foristell are), and
       sparse rural ZIPs with long drives and few houses sit one tier
       down (as Franklin does). Lincoln County is on the data alone.
       Income beside each where a figure was found; "est." where none
       was and the tier is a judgement from the neighbours. Anything
       already listed above was left exactly as decided. */

    // Jefferson County - the I-55 and Highway 30 corridors by income
    '63012':'Standard',  // Barnhart             $96,099
    '63052':'Standard',  // Imperial             $92,922
    '63019':'Standard',     // Crystal City         $72,569; Corey 2026-11-29: Value, by area income
    '63048':'Standard',      // Herculaneum          est. ~$70k
    '63070':'Standard',      // Pevely               $65,211
    '63051':'Standard',      // House Springs        $79,940
    '63053':'Standard',      // Kimmswick            est., next to Imperial
    '63057':'Standard',      // Liguori              est., next to Barnhart
    '63050':'Standard',      // Hillsboro            $87,371 but sparse, far
    '63016':'Standard',      // Cedar Hill           $86,359 but sparse, far
    '63020':'Standard',     // De Soto              $70,824, far south
    '63023':'Standard',     // Dittmer              rural
    '63066':'Standard',     // Morse Mill           rural
    '63065':'Standard',     // Mapaville            rural
    '63087':'Standard',     // Valles Mines         rural

    // St. Louis County - the rest of it
    '63025':'Premium',  // Eureka               est. ~$110k
    '63088':'Standard',      // Valley Park          est. ~$80k
    '63123':'Standard',      // Affton               $77,055
    '63044':'Standard',      // Bridgeton            $77,819
    '63143':'Standard',      // Maplewood            est. ~$65k
    '63125':'Standard',     // Lemay                $61,624
    '63114':'Standard',     // Overland             $55,870
    '63042':'Standard',     // Hazelwood            $49,453
    '63074':'Standard',     // St. Ann              $51,610
    '63135':'Standard',     // Ferguson             $55,179
    '63134':'Standard',     // Berkeley             est.
    '63121':'Standard',     // Normandy             est.
    '63133':'Standard',     // Wellston             est.
    '63136':'Standard',     // Jennings / north     est.
    '63137':'Standard',     // Moline Acres         est.
    '63138':'Standard',     // Spanish Lake         est.
    '63140':'Standard',     // Riverview            est.
    '63045':'Standard',     // Earth City           industrial

    // St. Louis City - the neighbourhoods with yards
    '63139':'Standard',      // St. Louis Hills      est. ~$70k
    '63109':'Standard',      // Lindenwood/Princeton Hts  $64,741
    '63110':'Standard',      // The Hill / Shaw      $62,732
    '63104':'Standard',      // Soulard / Lafayette Sq  $65,011
    '63108':'Standard',      // Central West End     $51,092 but house values high
    '63116':'Standard',     // Tower Grove South    $53,003
    '63118':'Standard',     // Benton Park / Cherokee  $46,537
    '63111':'Standard',     // Carondelet           $32,283
    '63112':'Standard',     // West End             $41,806
    '63101':'Standard','63102':'Standard','63103':'Standard',   // downtown, no yards
    '63106':'Standard','63107':'Standard','63113':'Standard',   // north city
    '63115':'Standard','63120':'Standard','63147':'Standard',

    // St. Charles County - the far west and the river bottoms
    '63348':'Premium',   // Foristell            $115,661, past Wentzville: the drive
    '63365':'Premium',   // New Melle            est. ~$120k, far out
    '63332':'Premium',   // Augusta              $146,146
    '63341':'Premium',   // Defiance             $170,598
    '63373':'Standard',     // Portage des Sioux    rural, floodplain
    '63386':'Standard',     // West Alton           rural, floodplain

    // Lincoln County - on the income data, as Jesse asked (Oct 2026):
    // the Highway 61 towns are Standard, the rural rest Core
    '63362':'Standard',  // Moscow Mills         $85,300
    '63389':'Standard',  // Winfield             $92,646
    '63369':'Standard',  // Old Monroe           est., between the two
    '63343':'Standard',      // Elsberry             $71,523
    '63347':'Standard',      // Foley                rural, est. ~$70k
    '63349':'Standard',      // Hawk Point           rural, est. ~$70k
    '63377':'Standard',      // Silex                rural, est. ~$70k

    // Warren County
    '63390':'Standard',  // Wright City          $80,152
    '63381':'Standard',  // Truesdale            est., next to Warrenton
    '63357':'Standard',     // Marthasville         rural, far

    /* ---- Illinois, Oct 2026: priced off the table now ----
       Enough Illinois leads were landing in "we'll email you a price"
       that the hand-quote queue became the bottleneck. The 15 ZIPs above
       (Alton, Edwardsville, Granite City, Collinsville, Belleville ...)
       keep the tiers they were given; these fill in the rest of Madison,
       St. Clair and Monroe counties. To go back to hand-pricing the whole
       state, put '620','622' back in manualPrefixes below. */

    // Madison County
    '62281':'Premium',   // St. Jacob            $132,000
    '62097':'Standard',  // Worden               $91,011
    '62067':'Standard',      // Moro                 $72,431
    '62001':'Standard',      // Alhambra             est. ~$75k
    '62061':'Standard',      // Marine               est. ~$80k
    '62046':'Standard',      // Hamel                est. ~$80k
    '62021':'Standard',      // Dorsey               rural
    '62024':'Standard',     // East Alton           $56,761
    '62018':'Standard',     // Cottage Hills        $40,438
    '62048':'Standard',     // Hartford             est. ~$45k
    '62084':'Standard',     // Roxana               est. ~$55k
    '62087':'Standard',     // South Roxana         est.
    '62060':'Standard',     // Madison              est.
    '62090':'Standard',     // Venice               est.
    '62058':'Standard',     // Livingston           rural
    '62074':'Standard',     // New Douglas          rural

    // St. Clair County
    '62243':'Standard',  // Freeburg             $103,342
    '62258':'Standard',  // Mascoutah            $94,655
    '62260':'Standard',  // Millstadt            $91,039
    '62285':'Standard',  // Smithton             est. ~$95k
    '62221':'Standard',      // Belleville east      $82,271
    '62208':'Standard',      // Fairview Heights     $80,205
    '62223':'Standard',      // Belleville / Swansea $73,700
    '62226':'Standard',      // Belleville west      $70,797
    '62225':'Standard',      // Scott AFB            military housing
    '62254':'Standard',      // Lebanon              est. ~$75k
    '62264':'Standard',      // New Athens           est. ~$65k
    '62289':'Standard',      // Summerfield          est.
    '62232':'Standard',     // Caseyville           $64,269
    '62239':'Standard',     // Dupo                 $61,191
    '62240':'Standard',     // East Carondelet      est.
    '62257':'Standard',     // Marissa              est. ~$55k
    '62255':'Standard',     // Lenzburg             rural
    '62282':'Standard',     // St. Libory           rural
    '62206':'Standard',     // Cahokia              $33,838
    '62201':'Standard','62203':'Standard','62204':'Standard','62205':'Standard','62207':'Standard',   // East St. Louis / Centreville

    // Monroe County
    '62298':'Standard',  // Waterloo             $101,155
    '62295':'Standard',  // Valmeyer             $87,989
    '62244':'Standard',      // Fults                rural
    '62248':'Standard',      // Hecker               rural
    '62256':'Standard',      // Maeystown            rural
    '62279':'Standard'       // Renault              rural
  },
  // Metro ZIP prefixes we run routes in. Anything outside is "no route yet".
  areaPrefixes: ['630','631','633','620','622'],
  /* ZIP prefixes that get a hand-built quote instead of a table price.
     Illinois ('620','622') lived here from Sep to Oct 2026, when the
     routes over there were thin; it came out when the hand-quote queue
     became the bottleneck. Empty means everything in the area prices off
     the table. The hand-quote path itself still works - put a prefix back
     here and those leads say "we'll email you a price" again. */
  manualPrefixes: []
};

/* Today in Central time, as yyyy-mm-dd. A test (or the page builder) can pin
   it with CLPPS_TODAY. */
function clppsToday(){
  try { if (typeof CLPPS_TODAY === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(CLPPS_TODAY)) return CLPPS_TODAY; } catch (e) {}
  try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) {}
  return new Date().toISOString().slice(0, 10);
}
/* What a one-time cleanup starts at on a given day. */
function clppsOnetimeBase(day){
  var p = CLPPS_PRICING.onetimeWas, d = day || clppsToday();
  (CLPPS_PRICING.onetimeSteps || []).forEach(function(st){ if (d >= st.from) p = st.price; });
  return p;
}
CLPPS_PRICING.onetimeWas = CLPPS_PRICING.onetime;
CLPPS_PRICING.onetime = clppsOnetimeBase();

/* Commercial station service. opts: { stations, freq: 'weekly'|'biweekly',
   rolls: rolls of bags a month we supply (0 = the property supplies its own) }.
   Returns null with no stations. The visit minimum applies to the service,
   before bags. */
function clppsStations(opts){
  var C = CLPPS_PRICING.commercial, n = parseInt(opts && opts.stations, 10) || 0;
  if (!C || n < 1) return null;
  var freq = opts.freq === 'biweekly' ? 'biweekly' : 'weekly', each = C.station[freq], visits = C.visits[freq];
  var raw = n * each, perVisit = Math.max(raw, C.minVisit), rolls = Math.max(0, parseFloat(opts.rolls) || 0);
  var service = Math.round(perVisit * visits), bags = Math.round(rolls * C.bagRoll);
  return { stations: n, freq: freq, each: each, perVisit: perVisit, minimum: raw < C.minVisit, visits: visits,
           service: service, rolls: rolls, bags: bags, monthly: service + bags,
           text: n + (n === 1 ? ' station' : ' stations') + ' serviced ' + (freq === 'biweekly' ? 'every other week' : 'weekly') + ': $' + perVisit + ' a visit' +
                 (raw < C.minVisit ? ' (the $' + C.minVisit + ' visit minimum)' : ' ($' + each + ' a station)') + ', about $' + service + '/mo' +
                 (bags ? ', plus $' + bags + '/mo for bags' : '') };
}

/* An unlisted ZIP inside the service area prices as Value. That is a
   deliberate floor, NOT a judgement that the area is cheap - Ladue and
   Des Peres both sat there for months purely because nobody had typed
   them in. If a ZIP starts showing up in the leads and is not on the
   list above, check what it should be rather than assuming Value was
   chosen on purpose. */
function clppsZipTier(zip){
  var z = String(zip || '').trim();
  return CLPPS_PRICING.zips[z] || 'Premium';   // a ZIP nobody has placed is Premium (Jesse, 29 Dec 2026); it was Value
}
function clppsInArea(zip){
  var z = String(zip || '').trim();
  return /^\d{5}$/.test(z) && CLPPS_PRICING.areaPrefixes.indexOf(z.substring(0, 3)) >= 0;
}
function clppsRound(v){ return Math.round(v + 1e-9); }

/* One-time labour price for a given number of minutes on site. */
function clppsOnetime(minutes){
  var P = CLPPS_PRICING;
  var m = parseInt(minutes, 10);
  if (!m || m < P.onetimeMinutes) m = P.onetimeMinutes;
  var extra = Math.ceil((m - P.onetimeMinutes) / P.onetimeBlock);
  return { minutes: m, blocks: extra, price: P.onetime + extra * P.onetimeBlockPrice };
}

/* Is deodorize being done right now? 'on' or 'off'. The tracker's switch,
   fetched by reviews.js and remembered for an hour, wins; otherwise the
   default above. */
function clppsDeoSeason(){
  try {
    if (typeof window !== 'undefined'){
      if (window.CLPPS_DEO_SEASON === 'on' || window.CLPPS_DEO_SEASON === 'off') return window.CLPPS_DEO_SEASON;
      var c = JSON.parse(localStorage.getItem('clpps_public') || 'null');
      if (c && (c.deo === 'on' || c.deo === 'off')) return c.deo;
    }
  } catch (e) {}
  return CLPPS_PRICING.deoSeasonDefault === 'on' ? 'on' : 'off';
}

/* Litter box exchange. opts: { pans, freq: 'weekly'|'biweekly', brand: bool }.
   Returns null when there are no pans, { manual:true } past maxPans, else
   the per-visit and monthly price and a sentence for the quote. */
function clppsLitter(opts){
  var L = CLPPS_PRICING.litter, pans = parseInt(opts && opts.pans, 10) || 0;
  if (!L || pans < 1) return null;
  var freq = opts.freq === 'biweekly' ? 'biweekly' : 'weekly', t = L[freq], brand = !!opts.brand;
  if (pans > L.maxPans) return { manual: true, pans: pans, freq: freq, brand: brand };
  var perVisit = t.first + (pans - 1) * t.extra + (brand ? L.brand : 0);
  var monthly = Math.round(perVisit * t.visits);
  return { manual: false, pans: pans, freq: freq, brand: brand, perVisit: perVisit, monthly: monthly, visits: t.visits,
           text: 'litter box exchange, ' + pans + (pans === 1 ? ' box' : ' boxes') + ' ' + (freq === 'biweekly' ? 'every other week' : 'weekly') +
                 (brand ? ', name-brand litter' : '') + ': $' + perVisit + ' a visit, about $' + monthly + '/mo' };
}

/* opts: { zip, dogs (1-4, or 5 = custom), freq: 'twiceweekly'|'weekly'|'biweekly'|'onetime',
           deo: 'none'|'every'|'eo', waiveInitial: bool, minutes: one-time job length,
           pans, panFreq, panBrand: a litter box exchange on top (see clppsLitter) }
   Returns the full breakdown, or { manual:true, reason } for custom quotes. */
function clppsQuote(opts){
  var P = CLPPS_PRICING;
  var dogs = parseInt(opts.dogs, 10) || 1;
  var freq = opts.freq || 'weekly';
  var deo  = opts.deo || 'none';
  var tier = clppsZipTier(opts.zip);
  var mult = P.tiers[tier];
  var lit = clppsLitter({ pans: opts.pans, freq: opts.panFreq, brand: opts.panBrand });

  // Illinois before anything else: no automatic price, whatever they picked.
  var zp = String(opts.zip || '').trim().substring(0, 3);
  if (P.manualPrefixes && P.manualPrefixes.indexOf(zp) >= 0){
    return { manual:true, reason:'illinois', tier:tier, mult:mult, dogs:dogs, freq:freq };
  }
  if (freq === 'onetime'){
    var job = clppsOnetime(opts.minutes);
    var deoOnce = deo !== 'none' ? P.deodorize : 0;
    var ot = job.price + deoOnce;
    return { manual:false, freq:freq, tier:tier, mult:1, dogs:dogs,
             base:P.onetime, service:job.price, minutes:job.minutes, blocks:job.blocks,
             deoAmt:deoOnce, deoMo:deoOnce, treatments: deoOnce ? 1 : 0,
             total:ot, per:'', first:ot, initial:0, litter: lit, litterMo: 0,
             agree:'$' + ot + ' one-time cleanup' +
               (job.blocks ? ' (' + job.minutes + " minutes: $" + P.onetime + ' for the first ' + P.onetimeMinutes +
                             ' plus ' + job.blocks + ' \u00d7 $' + P.onetimeBlockPrice + ')'
                           : ' (up to ' + P.onetimeMinutes + ' minutes on site)') +
               (deoOnce ? ' (includes $15 deodorize & sanitize)' : '') +
               (lit && !lit.manual ? ', plus ' + lit.text : '') };
  }
  if (dogs > P.maxDogs){
    return { manual:true, reason:'5+ dogs', tier:tier, mult:mult, dogs:dogs, freq:freq };
  }
  if (freq === 'monthly'){
    // Retired plan. Never guess a number for it.
    return { manual:true, reason:'monthly plan retired', tier:tier, mult:mult, dogs:dogs, freq:freq };
  }
  var base = P.base[dogs], service, visits;
  var weekly = clppsRound(base * mult);     // every plan is priced off the weekly number
  if (freq === 'twiceweekly'){
    var tw = weekly * P.twiceWeeklyFactor;  // double it, less the 10% discount
    service = P.roundTwiceWeekly ? clppsRound(tw) : Math.round(tw * 100) / 100;
    visits = 8;
  } else if (freq === 'biweekly'){
    service = clppsRound(base * mult * P.eowFactor);   // off the base, not the rounded weekly: the Sep 2-8 numbers exactly
    visits = 2;
  } else {
    service = weekly;
    visits = 4;
  }
  // Floor applies to weekly and twice a week, not just one dog: flooring only
  // the single-dog price would leave two dogs cheaper than one. Every other
  // week is exempt: the floor arrived on 8 September alongside weekly + $10,
  // and the 2-8 September prices it is back on ran under it (Value, 1 dog: $63).
  if (P.minRecurring && freq !== 'biweekly' && service < P.minRecurring) service = P.minRecurring;
  var treatments = deo === 'every' ? visits : (deo === 'eo' ? Math.round(visits / 2) : 0);
  var deoMo = treatments * P.deodorize;
  var litterMo = lit && !lit.manual ? lit.monthly : 0;
  var total = service + deoMo + litterMo;
  var initial = (opts.waiveInitial || P.waiveInitialClean) ? 0 : P.initialClean;
  var first = total + initial;
  var agree = '$' + total + '/mo' +
    (deoMo ? ' (includes ' + treatments + ' deodorize treatments at $15 each)' : '') +
    (litterMo ? ' (includes ' + lit.text + ')' : '') +
    (initial ? ', with a first invoice of $' + first + ' including the one-time $' + initial + ' initial clean'
             : ', with the $' + P.initialClean + ' initial clean fee waived');
  return { manual:false, freq:freq, tier:tier, mult:mult, dogs:dogs,
           base:base, service:service, visits:visits, treatments:treatments, deoMo:deoMo,
           litter: lit, litterMo: litterMo, yardMo: service + deoMo,
           total:total, per:'/mo', initial:initial, first:first, agree:agree };
}
