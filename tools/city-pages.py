#!/usr/bin/env python3
"""The city landing pages, from one list.

Why this exists
---------------
A search for "pooper scooper St. Peters MO" returned three competitors and
not us, although our St. Peters page exists, is in the sitemap and is
canonical. Part of the reason was on the page: no city page linked to any
other, so each one had exactly one inbound link, from the home footer.
Five more pages built by hand would have been five more orphans, and the
sitemap and footer would have drifted the first time somebody forgot one.

So the city list lives here, once, and this script:

  * builds a page for any city in CITIES that has none yet, from the
    St. Peters page as a template plus the copy below;
  * rewrites the "Also serving" strip on EVERY city page, so each links to
    all the others (a marked block - hand-written copy is never touched);
  * adds a "weekly from $X/mo" line to every city page, computed in the
    browser from pricing.js for that city's ZIP, so a page can never quote
    a price the website would not;
  * corrects the structured data: the business address is St. Peters on
    every page, the city is the area SERVED;
  * keeps sitemap.xml and the home-page footer list in step.

Adding a city later is one entry in CITIES plus its copy in COPY, then:

    python3 tools/city-pages.py          # write everything
    python3 tools/city-pages.py --check  # exit 1 if anything is out of step
    python3 tools/stamp-assets.py        # the new pages load pricing.js

Copy for an existing page is never regenerated. Only the marked blocks are.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://www.clpropetservices.com'

# slug, display name, state, the ZIP the price line is computed from,
# the county line used in the hero, and whether lots there commonly run
# over a quarter acre (which changes what the price line promises).
CITIES = [
    ('st-peters',        'St. Peters',       'MO', '63376', 'St. Charles County', False),
    ('st-charles',       'St. Charles',      'MO', '63303', 'St. Charles County', False),
    ('ofallon',          "O'Fallon",         'MO', '63366', 'St. Charles County', False),
    ('wentzville',       'Wentzville',       'MO', '63385', 'St. Charles County', False),
    ('cottleville',      'Cottleville',      'MO', '63376', 'St. Charles County', False),
    ('dardenne-prairie', 'Dardenne Prairie', 'MO', '63368', 'St. Charles County', False),
    ('lake-st-louis',    'Lake St. Louis',   'MO', '63367', 'St. Charles County', True),
    ('florissant',       'Florissant',       'MO', '63031', 'St. Louis County',   False),
    ('creve-coeur',      'Creve Coeur',      'MO', '63141', 'St. Louis County',   False),
    ('chesterfield',     'Chesterfield',     'MO', '63017', 'St. Louis County',   True),
    ('wildwood',         'Wildwood',         'MO', '63038', 'St. Louis County',   True),
    ('ballwin',          'Ballwin',          'MO', '63011', 'St. Louis County',   False),
    ('st-louis',         'St. Louis',        'MO', '63109', 'St. Louis County',   False),   # 63109, a Standard city ZIP: 63105 is Clayton, Premium since Dec 2026, and has its own page
    ('pacific',          'Pacific',          'MO', '63069', 'Franklin County',    False),
    ('belleville-il',    'Belleville',       'IL', '62220', 'St. Clair County',   False),
    # Added Nov 2026: every town with customers on the books or a priced ZIP
    # and no page of its own. Jesse: "make sure all pages are about that city".
    ('weldon-spring',    'Weldon Spring',    'MO', '63304', 'St. Charles County', True),
    ('eureka',           'Eureka',           'MO', '63025', 'St. Louis County',   True),
    ('hazelwood',        'Hazelwood',        'MO', '63042', 'St. Louis County',   False),
    ('maryland-heights', 'Maryland Heights', 'MO', '63043', 'St. Louis County',   False),
    ('kirkwood',         'Kirkwood',         'MO', '63122', 'St. Louis County',   False),
    ('ladue',            'Ladue',            'MO', '63124', 'St. Louis County',   True),
    ('des-peres',        'Des Peres',        'MO', '63131', 'St. Louis County',   False),
    ('fenton',           'Fenton',           'MO', '63026', 'St. Louis County',   False),
    ('manchester',       'Manchester',       'MO', '63021', 'St. Louis County',   False),
    ('arnold',           'Arnold',           'MO', '63010', 'Jefferson County',   False),
    ('troy',             'Troy',             'MO', '63379', 'Lincoln County',     True),
    ('edwardsville-il',  'Edwardsville',     'IL', '62025', 'Madison County',     False),
    ('alton-il',         'Alton',            'IL', '62002', 'Madison County',     False),
    ('collinsville-il',  'Collinsville',     'IL', '62234', 'Madison County',     False),
    ('ofallon-il',       "O'Fallon",         'IL', '62269', 'St. Clair County',   False),
    ('columbia-il',      'Columbia',         'IL', '62236', 'Monroe County',      True),
    ('waterloo-il',      'Waterloo',         'IL', '62298', 'Monroe County',      True),
    # Added Dec 2026 (Jesse: "feel free to make more city pages ... better
    # for SEO"): towns with a priced ZIP, most with a customer on the books,
    # and no page of their own.
    ('clayton',          'Clayton',          'MO', '63105', 'St. Louis County',   False),
    ('webster-groves',   'Webster Groves',   'MO', '63119', 'St. Louis County',   False),
    ('university-city',  'University City',  'MO', '63130', 'St. Louis County',   False),
    ('oakville',         'Oakville',         'MO', '63129', 'St. Louis County',   False),
    ('sunset-hills',     'Sunset Hills',     'MO', '63127', 'St. Louis County',   True),
    ('town-and-country', 'Town and Country', 'MO', '63131', 'St. Louis County',   True),
    ('ellisville',       'Ellisville',       'MO', '63011', 'St. Louis County',   False),
    ('valley-park',      'Valley Park',      'MO', '63088', 'St. Louis County',   False),
    ('festus',           'Festus',           'MO', '63028', 'Jefferson County',   False),
    ('hillsboro',        'Hillsboro',        'MO', '63050', 'Jefferson County',   True),
    ('imperial',         'Imperial',         'MO', '63052', 'Jefferson County',   False),
    ('union',            'Union',            'MO', '63084', 'Franklin County',    False),
    ('washington',       'Washington',       'MO', '63090', 'Franklin County',    False),
    ('warrenton',        'Warrenton',        'MO', '63383', 'Warren County',      False),
    ('glen-carbon-il',   'Glen Carbon',      'IL', '62034', 'Madison County',     False),
    ('granite-city-il',  'Granite City',     'IL', '62040', 'Madison County',     False),
]

# The hand-written part of a NEW page: two lead paragraphs that could only
# be about that city. Existing pages keep whatever they already say.
COPY = {
    'clayton': [
        "Clayton is the county seat, and behind the office towers it is a town of tight, well-kept lots: the streets off Wydown Boulevard, the DeMun neighborhood, and the blocks around Shaw Park. We already scoop in Clayton, so adding a yard here means a stop on a route that exists, not a special trip.",
        "Yards here are small and close to the neighbors, which is exactly where a missed week shows and smells first. The form below prices a yard up to a quarter acre on the spot, and we haul everything away so nothing sits in your bin until trash day."
    ],
    'webster-groves': [
        "Webster Groves is century homes, big old trees and dogs on every block, from Old Webster and Lockwood Avenue out to the streets around Webster University. It sits right beside Kirkwood on our south-county run.",
        "Those trees matter to us: in the fall a Webster yard is under leaves, and waste hides. We work the whole yard on foot every visit rather than glancing from the gate, and the form below shows your price in under a minute for a yard up to a quarter acre."
    ],
    'university-city': [
        "University City runs from the Delmar Loop west past Heman Park, and most of it is brick houses on modest fenced lots with an alley out back. That is a quick, clean stop for us, and it prices that way.",
        "A small yard fills up fast with one dog, faster with two. Weekly keeps a U City yard usable all year; every other week is there for a single small dog. Put your ZIP in the form below and the price is on the screen straight away."
    ],
    'oakville': [
        "Oakville is the south end of St. Louis County, the neighborhoods off Telegraph Road and Baumgartner between the Mississippi and the Meramec, down toward Bee Tree and Cliff Cave parks. We already have customers here.",
        "Most Oakville yards are fenced subdivision lots under a quarter acre, so the price you see in the form below is the price you pay. We latch the gate behind us and send a photo of it closed after every visit."
    ],
    'sunset-hills': [
        "Sunset Hills sits where Watson Road meets Lindbergh, around Laumeier Sculpture Park and down toward the Meramec. Lots here run larger and more wooded than in the towns around it.",
        "The form below prices a yard up to a quarter acre instantly. A good many Sunset Hills lots are bigger than that, and for those we look at the property and send a real number within one business day, because the time on site is what we are pricing."
    ],
    'town-and-country': [
        "Town and Country is acre lots along Clayton Road and Mason Road, backing up to Queeny Park. It sits between Chesterfield and Des Peres, both of which we already serve.",
        "Almost nothing here is a quarter acre, so the honest answer is that most Town and Country yards get a hand-built quote. Fill in the form and we look at the lot and send a real price within one business day. If the dogs only use part of the property, tell us and we price that part."
    ],
    'ellisville': [
        "Ellisville is the stretch of Manchester Road between Ballwin and Wildwood, around Bluebird Park and Clarkson Road. Our west-county run passes through it on the way to both.",
        "These are family subdivisions with fenced yards and, more often than not, a dog or two that live outside half the day. The form below shows your price in under a minute for a yard up to a quarter acre, haul-away included."
    ],
    'valley-park': [
        "Valley Park sits on the Meramec River along Highway 141, with Lone Elk Park on its edge. We already scoop here, between our Fenton and Manchester stops.",
        "River-bottom yards stay wet after rain, and wet waste is the kind that gets tracked into the house. A regular visit keeps ahead of it. The form below prices your yard on the spot, up to a quarter acre."
    ],
    'festus': [
        "Festus and its twin, Crystal City, are the heart of Jefferson County's river side, just off I-55. We have customers in Festus now and run down that way on a set day each week.",
        "Because it is a long drive from our base in St. Peters, we keep Festus on one route day, so tell us on the form if a particular day will not work for you. The price shows instantly for a yard up to a quarter acre."
    ],
    'hillsboro': [
        "Hillsboro is the Jefferson County seat, out Highway 21, and a yard here is as likely to be two acres as a town lot. We serve Hillsboro on the same day as the rest of our Jefferson County stops.",
        "For a town lot the form below gives you a price straight away. For acreage, tell us roughly where the dogs go: we price the area they use, not the whole property, and send a real number within one business day."
    ],
    'imperial': [
        "Imperial is northern Jefferson County along I-55, the subdivisions off Seckman Road and Old Lemay Ferry, near the Mastodon State Historic Site. It lies between our Arnold and Festus stops.",
        "Most Imperial yards are fenced subdivision lots, which is the simplest job there is for us and the easiest to price. Put your ZIP and number of dogs in the form below and your monthly price is on the screen."
    ],
    'union': [
        "Union is the Franklin County seat, where Highway 50 meets Highway 47. We already have customers in Union and come out this way on a set route day.",
        "It is a long run from our base, so we keep Franklin County to one day a week, and that is what keeps the price sensible. The form below shows it for a yard up to a quarter acre; anything bigger gets a real quote within one business day."
    ],
    'washington': [
        "Washington sits on the Missouri River at Highway 100 and Highway 47, with its old brick downtown above the riverfront. It is on the same Franklin County run as our Union and Pacific stops.",
        "Older in-town lots here are small and easy; the newer subdivisions on the south side run a little bigger. Either way the form below prices a yard up to a quarter acre on the spot, and haul-away is included every visit."
    ],
    'warrenton': [
        "Warrenton is the Warren County seat on I-70, the next stop west past Wentzville and Foristell, which our trucks already reach every week.",
        "Tell us on the form whether you are in town or out on acreage. A town lot is priced instantly below; for a larger property we price the part the dogs use and send you a real number within one business day."
    ],
    'glen-carbon-il': [
        "Glen Carbon sits right beside Edwardsville along Route 157 and Route 159, and it is the same trip across the river for us.",
        "These are mostly newer subdivisions with fenced back yards. The form below shows your price for a yard up to a quarter acre, and every visit ends with the gate latched and a photo sent to you."
    ],
    'granite-city-il': [
        "Granite City is just across the river in Madison County, the neighborhoods around Wilson Park and off Nameoki Road. We already scoop here.",
        "Lots in Granite City are compact, so a visit is quick and a missed week is noticeable. Weekly is the plan most people pick; every other week suits one small dog. Your price is in the form below."
    ],
    'lake-st-louis': [
        "Lake St. Louis is the far end of our St. Charles County routes, and we are there every week anyway - the trucks run out Highway 40 to Wentzville and back, so the Meadows, Hawk Ridge and the subdivisions along Lake Saint Louis Boulevard are on the way, not out of it.",
        "Lots here run bigger than in St. Peters, especially on the lake side and out toward Wyndgate. The form below prices a yard up to a quarter acre instantly; for anything larger we look at it properly and send a real number within a business day, because the time on site is what we are actually pricing."
    ],
    'wildwood': [
        "Wildwood is horse country with a Town Center, and a yard here can be a quarter acre or ten. Our west-county route already runs Chesterfield and Ballwin, so the neighborhoods off Highway 100 and Manchester, out toward Babler State Park, are a short leg further rather than a special trip.",
        "Because so many Wildwood lots are well over a quarter acre, the honest thing to say up front is that most Wildwood yards get a hand-built quote. Fill in the form and we look at the lot and send a real price within a business day - no table, no guessing."
    ],
    'dardenne-prairie': [
        "Dardenne Prairie sits between O'Fallon and Lake St. Louis, and our trucks cross it on the way to both. The subdivisions off Bryan Road, Hanley Road and Highway N are already on weekly routes, so adding a yard here is a stop on a route we already run.",
        "Newer houses, fenced yards, young dogs with energy to burn - Dardenne Prairie is almost exactly what a weekly scoop was invented for. Most yards here are under a quarter acre, so the price you see online is the price."
    ],
    'creve-coeur': [
        "Creve Coeur is where our St. Louis County route meets the city: the neighborhoods between Olive Boulevard and Ladue Road, around Creve Coeur Park and along Lindbergh, with the kind of established, tree-lined yards that collect more than a new subdivision ever does.",
        "Both halves of Creve Coeur are on our list - the 63141 side and the 63146 side - and the form knows which is which, so the number it shows is the number we charge. Mature yards with privacy fences are our bread and butter."
    ],
    'weldon-spring': [
        "Weldon Spring is on the way to everywhere we go: Highway 40 and Highway 94 run right through it, so Whitmoor, the subdivisions off Independence Road and the streets behind Francis Howell High are on a weekly route already. Several Whitmoor Drive neighbors are customers, which is the surest sign a street is easy for us to serve well.",
        "Yards here lean large, especially around the country club and toward the Busch Conservation Area, so the honest line is this: a lot up to a quarter acre gets its price on screen in the form below, and a bigger one gets a real quote from us within a business day. Either way, haul-away and photo proof after every visit."
    ],
    'eureka': [
        "Eureka is the southern end of our west-county route, down Highway 109 from Wildwood and along I-44, and the trucks are in Rockwood Parc, Forest Run and the subdivisions off Williams Road every week. Customers in both already, so a new yard here slots in rather than starting a route from scratch.",
        "Between the Meramec, Route 66 State Park and the bigger lots toward Allenton, Eureka yards come in every size. Up to a quarter acre, the form below shows your price in under a minute; larger than that, we look at the lot properly and send a real number within a business day."
    ],
    'hazelwood': [
        "Hazelwood is north county proper: the neighborhoods between Howdershell Road and Lindbergh, around Hazelwood Central and east toward the airport, with fenced yards built for dogs and the Florissant route next door. Riderwood and Lynn Haven are on our list, so your street probably is too.",
        "Hazelwood is on our Standard price list, and the form below shows the price for your yard in under a minute. Weekly is the plan most Hazelwood customers pick; every other week is there if the yard is small or the dog is."
    ],
    'maryland-heights': [
        "Maryland Heights sits where our St. Charles County route crosses the river into St. Louis County, so the streets off Dorsett Road, around Creve Coeur Lake Park and up toward Westport are passed twice a week on the way to somewhere else. Millwell Drive has been on the schedule for over a year.",
        "Mostly established subdivisions with privacy fences and a dog or two, which is exactly the yard a weekly scoop was built for. Maryland Heights prices at our Standard rate, and the form below shows your number instantly for any lot up to a quarter acre."
    ],
    'kirkwood': [
        "Kirkwood is old trees, deep lots and dogs with a lot of yard to use: the streets between Manchester and Big Bend, around Kirkwood Park and the Magic House, out Geyer and Dougherty Ferry. Our Des Peres and Sunset Hills customers are minutes away, so Kirkwood is on the same weekly loop.",
        "Those deep Kirkwood lots are why people call us: more ground than a weekend has time for. Up to a quarter acre the form prices your yard on the spot; the bigger Kirkwood properties get a hand-built quote within a business day, and either way every visit ends with a latched gate and a photo."
    ],
    'ladue': [
        "Ladue is the heart of our central-county route: the lanes off Lindbergh and Clayton Road, around Tilles Park and Ladue Horton Watkins, where a yard can be a quarter acre or two. We are already on Rio Vista and in the streets around it every week.",
        "Many Ladue lots run well over a quarter acre, so most Ladue yards get a quote built by hand rather than a table price: fill in the form and we look at the property and send a real number within a business day. For the smaller lots, the price is on screen right away. Discreet, insured, gate always latched."
    ],
    'des-peres': [
        "Des Peres is Manchester Road, West County Center and the quiet subdivisions behind them along Dougherty Ferry and Ballas, and it is already a stop on our weekly west-county route. Chaltenham is on the schedule, and the streets around Des Peres Park are a short hop from it.",
        "Established yards, good fences, families with two dogs: Des Peres is a straightforward yard to serve well. It prices at our Premium tier, the number is on screen in under a minute for a lot up to a quarter acre, and photo proof follows every visit so you know it was done."
    ],
    'fenton': [
        "Fenton is the Meramec side of our south-county route, off Highway 30 and Highway 141, from Gravois Bluffs out to Fenton City Park and the subdivisions along Old Gravois. Our Valley Park and High Ridge customers are minutes away, so Fenton is on the same weekly loop.",
        "Fenton prices at our Standard rate and the form below shows your number instantly for any yard up to a quarter acre. Weekly is the most popular plan here; every other week is the economical choice for a smaller yard or an older dog."
    ],
    'manchester': [
        "Manchester shares a ZIP with Ballwin and shares our route with it too: the neighborhoods off Manchester Road and Highway 141, around Paul A. Schroeder Park and up toward Clarkson. We have been in these streets weekly for a long time, which is why the price is the same as Ballwin's.",
        "Fenced subdivision yards under a quarter acre are the Manchester norm, so the form below has your exact price in under a minute. Already have a scooper? Compare the price and the photo proof after every visit; we think it holds up."
    ],
    'arnold': [
        "Arnold is the top of Jefferson County and the start of our I-55 route south: the neighborhoods off Jeffco Boulevard and Highway 141, around Arnold City Park and the Rec Center, and out Richardson Road. Imperial and Barnhart are the next stops, so Arnold is served weekly, not once in a while.",
        "Arnold is on our Standard price list, and the form below shows your number in under a minute for a yard up to a quarter acre. Haul-away is included on every visit, which matters when the nearest bin is a long driveway away."
    ],
    'troy': [
        "Troy is the far north end of our routes, up Highway 61 past Moscow Mills, and we are there every week: Glen Court is on the schedule, and the subdivisions off Highway 47 and around the Lincoln County fairgrounds are the same trip. A Troy yard joins a route that already runs, which is what keeps the price the same as St. Peters.",
        "Lots here run bigger than in the suburbs, so two things are true: a yard up to a quarter acre gets its price on screen in the form below, and anything larger, acreage especially, gets a real quote from us within a business day. Every visit, waste hauled away and a photo to prove it."
    ],
    'edwardsville-il': [
        "Edwardsville is our main stop across the river in Madison County: the streets around SIUE, Leclaire and the subdivisions off Route 159 and Governors' Parkway, with Glen Carbon and Maryville on the same loop. Van Etten families on the Tanzanite Trail side are already customers.",
        "Illinois yards price off the same table as Missouri now, and Edwardsville sits at our Premium tier. Type your ZIP in the form below and the number is on screen in under a minute, for any yard up to a quarter acre; larger lots toward Moro and the county line get a real quote within a business day."
    ],
    'alton-il': [
        "Alton is the river town at the top of the Metro East, and our Madison County route runs up Route 3 and the Great River Road to get there: the streets above the riverfront, around Alton High and out toward Godfrey, plus Oakhurst and the neighborhoods behind it where we already have customers.",
        "Alton is on our Standard price list, and the form below shows the price for your yard instantly. Older houses here often mean older fences and gates; we latch every one and send a photo after every visit, so you never wonder whether the dog can get out."
    ],
    'collinsville-il': [
        "Collinsville is the middle of our Metro East route, at the I-55 and I-70 split: the neighborhoods up the hill from Route 159, around Woodland Park and Collinsville High, with Maryville and Caseyville a few minutes either side. We pass the catsup bottle most weeks.",
        "Collinsville is on our Standard price list, and the form below shows your number in under a minute for a yard up to a quarter acre. Weekly is the plan most Collinsville customers choose; every other week is there for a smaller yard."
    ],
    'ofallon-il': [
        "O'Fallon, Illinois is the biggest town on our St. Clair County route and the one we reach first off I-64: the subdivisions off Route 50 and Green Mount Road, around O'Fallon Township High and Family Sports Park, with Shiloh sharing the ZIP and Scott Air Force Base families a few minutes east.",
        "O'Fallon IL prices at our Standard rate, the same as St. Peters, and the form below shows your exact number instantly for any yard up to a quarter acre. Military and first responder discounts apply here as everywhere we work; mention it when we call."
    ],
    'columbia-il': [
        "Columbia is the Monroe County end of our Illinois route, down Route 3 from Dupo: Main Street and the bluffs, the newer subdivisions off Admiral Parkway and Bluffside, and the big lots toward the county line. A fast drive from the Jefferson Barracks bridge, which is why it can be weekly.",
        "Columbia lots run large, so two things are true: a yard up to a quarter acre gets its price on screen in the form below, and acreage gets a real quote from us within a business day. Columbia sits at our Premium tier; every visit includes haul-away and a photo."
    ],
    'waterloo-il': [
        "Waterloo is the courthouse square, Rogers Street and the subdivisions spreading out along Route 3 and Route 156, and it is the furthest south we run in Illinois: a Columbia customer and a Waterloo customer are the same trip, which is what makes a weekly route here work.",
        "Many Waterloo yards are well over a quarter acre, so most get a quote built by hand: fill in the form and we look at the lot and send a real number within a business day. For the in-town lots, the price is on screen in under a minute, at our Standard rate."
    ],
    'ballwin': [
        "Ballwin and Manchester are the backbone of our west-county route - the long-settled neighborhoods off Manchester Road, Clayton Road and Holloway, around Vlasis Park, where yards are big enough to need help and fenced enough to keep a dog in all day.",
        "We price Ballwin the same as St. Peters, and the online form shows that number instantly for any yard up to a quarter acre. Already have a scooper? Compare the price and the photo proof; we think it holds up."
    ],
}

AREAS_START, AREAS_END = '<!-- areas:start -->', '<!-- areas:end -->'
SCHEMA_START, SCHEMA_END = '<!-- schema:start -->', '<!-- schema:end -->'

# Pages that are not cities but belong in the sitemap and the footer.
EXTRA_PAGES = [('service-areas', 'Service areas'), ('commercial', 'Commercial & HOA'), ('litter-box-exchange', 'Litter box exchange'),
               ('hoa-pet-waste-removal', 'HOA pet waste removal'), ('apartment-pet-waste-removal', 'Apartment pet waste removal'), ('pet-waste-station-service', 'Pet waste station service')]


def engine_prices():
    """Standard-tier, one-dog figures from pricing.js, for the offer catalogue.
    Shelled out to node because the price list is JavaScript on purpose - it
    is the one file the website quotes from."""
    import json, subprocess
    js = ("global.window=global;global.CLPPS_TODAY='9999-12-31';" + (ROOT / 'pricing.js').read_text() +
          ";const q=f=>clppsQuote({zip:'63376',dogs:1,freq:f}).service;"
          "console.log(JSON.stringify({weekly:q('weekly'),biweekly:q('biweekly'),twice:q('twiceweekly'),"
          "onetime:CLPPS_PRICING.onetime,deo:CLPPS_PRICING.deodorize,litter:CLPPS_PRICING.litter.weekly.first}))")
    out = subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def business_schema(page_url, area_name=None, area_state='MO'):
    """One LocalBusiness, identical on every page (same @id, so search engines
    merge them), with only areaServed narrowed on a city page. The business
    ADDRESS is St. Peters everywhere - a city page used to claim an address in
    its own city, which is a different, and wrong, thing."""
    P = engine_prices()
    offers = [
        ('Weekly pooper scooper service', 'Same day every week; full-yard sweep, waste hauled away, photo proof.', P['weekly'], 'MONTH'),
        ('Every-other-week pooper scooper service', 'Steady upkeep for lighter loads.', P['biweekly'], 'MONTH'),
        ('Twice-a-week pooper scooper service', 'For busy yards that stay spotless.', P['twice'], 'MONTH'),
        ('One-time yard cleanup', 'Spring cleanups, move-outs, party prep. Priced by time on site.', P['onetime'], None),
        ('Deodorize & sanitize treatment', 'Pet-safe odor treatment, per visit. Seasonal: paused once it drops below 50F.', P['deo'], None),
        ('Cat litter box exchange', 'Clean, lined litter boxes filled with fresh litter, swapped for the used ones on your porch. Weekly, per visit, first litter box.', P['litter'], None),
    ]
    cities_served = [{"@type": "City", "name": "%s, %s" % (n, st)} for _, n, st, *_ in CITIES]
    counties = ["St. Charles County, MO", "St. Louis County, MO", "St. Louis City, MO", "Franklin County, MO",
                "Jefferson County, MO", "Warren County, MO", "Lincoln County, MO", "Madison County, IL", "St. Clair County, IL", "Monroe County, IL"]
    return {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "@id": SITE + "/#business",
        "name": "CL Professional Pet Services LLC",
        "alternateName": "CLPPS",
        "description": "Locally owned pooper scooper and pet waste removal service based in St. Peters, MO, serving St. Charles County, St. Louis County and the wider St. Louis metro.",
        "url": page_url,
        "telephone": "+1-636-375-4342",
        "email": "info@clpropetservices.com",
        "image": SITE + "/images/share-card.jpg",
        "logo": SITE + "/images/logo.png",
        "address": {"@type": "PostalAddress", "addressLocality": "St. Peters", "addressRegion": "MO", "postalCode": "63376", "addressCountry": "US"},
        "geo": {"@type": "GeoCoordinates", "latitude": 38.7878, "longitude": -90.6290},
        "openingHoursSpecification": [{"@type": "OpeningHoursSpecification",
                                       "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
                                       "opens": "06:00", "closes": "16:00"}],
        "priceRange": "$$",
        "sameAs": ["https://www.facebook.com/clpps1"],
        "areaServed": ([{"@type": "City", "name": "%s, %s" % (area_name, area_state)}] if area_name else counties + cities_served),
        "aggregateRating": {"@type": "AggregateRating", "ratingValue": "5.0", "reviewCount": "41"},
        "hasOfferCatalog": {
            "@type": "OfferCatalog", "name": "Pet waste removal plans",
            "itemListElement": [{
                "@type": "Offer",
                "itemOffered": {"@type": "Service", "name": nm, "description": d, "areaServed": "St. Louis metro, MO"},
                "priceSpecification": dict({"@type": "UnitPriceSpecification", "price": str(price), "priceCurrency": "USD",
                                            "description": "from, 1 dog, Standard ZIP tier"},
                                           **({"unitCode": "MON"} if unit == 'MONTH' else {}))
            } for nm, d, price, unit in offers]
        },
    }


def schema_block(page_url, area_name=None, area_state='MO', crumbs=None):
    import json
    blocks = [business_schema(page_url, area_name, area_state)]
    if crumbs:
        blocks.append({"@context": "https://schema.org", "@type": "BreadcrumbList",
                       "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(crumbs)]})
    return (SCHEMA_START + '\n' +
            '\n'.join('<script type="application/ld+json">%s</script>' % json.dumps(b, ensure_ascii=False) for b in blocks) +
            '\n' + SCHEMA_END)


def description_for(name, state):
    """Keyword first, a promise, a phone number - and never longer than Google
    will show. A long town name drops the word 'online' rather than the end."""
    for extra in ('online ', ''):
        d = ("Pooper scooper service in %s, %s: weekly, every-other-week and one-time pet waste removal, with photo proof. "
             "Instant %squote or call (636) 375-4342." % (name, state, extra))
        if len(d) <= 160:
            return d
    raise SystemExit('description too long for ' + name)

PRICE_START, PRICE_END = '<!-- price:start -->', '<!-- price:end -->'


def city(slug):
    for c in CITIES:
        if c[0] == slug:
            return c
    raise SystemExit('unknown city ' + slug)


def areas_block(this_slug):
    links = []
    for slug, name, state, *_ in CITIES:
        if slug == this_slug:
            continue
        label = name + (' IL' if state == 'IL' else '')
        links.append('<a href="/%s/">%s</a>' % (slug, label))
    links.append('<a href="/service-areas/"><strong>All areas &amp; ZIP codes</strong></a>')
    return (AREAS_START +
            '\n  <h2>Also serving</h2>\n'
            '  <p class="areas">' + ' &middot; '.join(links) + '</p>\n  ' + AREAS_END)


def js(text):
    """Text going inside a single-quoted JavaScript string. O'Fallon has an
    apostrophe in it, and the first version of this file wrote it straight
    in - the script died on 'Fallon and the page showed the static sentence
    instead of the live price."""
    return text.replace('\\', '\\\\').replace("'", "\\'")


LITTER_LI = re.compile(r'\n    <li><strong>Cat litter box exchange</strong>[^\n]*</li>')


def litter_line(html):
    """Litter box exchange (23 Dec 2026) in each city's list of services, after
    the deodorize line, with the price from pricing.js. Rewritten on every
    run, so a price change reaches every city page."""
    li = ('\n    <li><strong>Cat litter box exchange</strong> &mdash; clean, filled litter boxes swapped for your used ones on your porch, '
          'from $%d a visit. <a href="/litter-box-exchange/">How it works</a></li>' % engine_prices()['litter'])
    html = LITTER_LI.sub('', html)
    m = re.search(r'\n\s*<li><strong>Deodorize &amp; sanitize</strong> add-on[^\n]*</li>', html)
    return html[:m.end()] + li + html[m.end():] if m else html


def price_block(slug, name, state, zip_, county, big_lots):
    # Static text first so the line is readable with scripts off and by
    # crawlers; the script then replaces it with the live figure.
    il_manual = any(p.startswith(('620', '622')) for p in engine_manual_prefixes())
    fallback = ('Illinois yards are priced by hand - send the form and you will have a real quote within one business day.'
                if (state == 'IL' and il_manual) else
                'Weekly service here starts around $85 a month for one dog. See the exact figure for your yard in the form.')
    note = (' Many lots here are over a quarter acre; those get a hand-built quote within a business day rather than a table price.'
            if big_lots else '')
    return (PRICE_START +
            '\n  <p class="price" id="city-price" data-zip="%s">%s%s</p>\n' % (zip_, fallback, note) +
            '''  <script>
  /* The price on this page comes from the same file the quote form uses, so
     the two can never disagree. If pricing.js is missing the static sentence
     above stays. */
  (function(){
    try {
      if (typeof clppsQuote !== 'function') return;
      var el = document.getElementById('city-price'), zip = el.getAttribute('data-zip');
      var one = clppsQuote({ zip: zip, dogs: 1, freq: 'weekly' });
      var two = clppsQuote({ zip: zip, dogs: 2, freq: 'weekly' });
      if (one.manual){
        el.textContent = 'We price %s by hand rather than off a table - send the form and you will have a real quote within one business day.';
        return;
      }
      el.innerHTML = 'Weekly service in %s is <strong>$' + one.service + ' a month</strong> for one dog and ' +
        '<strong>$' + two.service + '</strong> for two, with the initial clean ' +
        (one.initial ? 'at $' + one.initial + ' on the first invoice' : 'currently waived') + '.%s ' +
        'Every other week runs about 18%% under weekly; twice a week is almost double. ' +
        '<a href="/#quote">See your exact price</a>.';
    } catch (e) {}
  })();
  </script>
  ''' % (js(name), js(name), js(note)) + PRICE_END)


def live_reviews(html):
    """The badge reads its rating and count from the backend (reviews.js),
    with the typed figure as the fallback. One number, one place."""
    html = re.sub(r'<div class="badge"><span class="sc">([\d.]+)</span><span class="st">([^<]*)</span><small>on Google<br>(\d+) reviews</small></div>',
                  r'<div class="badge"><span class="sc" data-review-rating>\1</span><span class="st">\2</span><small>on Google<br><span data-review-count>\3 reviews</span></small></div>',
                  html, count=1)
    if 'src="/reviews.js' not in html:
        html = html.replace('  <script src="/meta-pixel.js', '  <script src="/reviews.js"></script>\n  <script src="/meta-pixel.js', 1)
    return html


def ensure_pricing_script(html):
    """Every city page loads pricing.js so the price line can compute."""
    if 'src="/pricing.js' in html:
        return html
    return html.replace('  <script src="/meta-pixel.js', '  <script src="/pricing.js"></script>\n  <script src="/meta-pixel.js', 1)


def ensure_ads_script(html):
    """Every page loads google-ads.js (Google Ads conversions; does nothing
    until its ID is filled in), straight after the Meta pixel."""
    if 'src="/google-ads.js' in html:
        return html
    return re.sub(r'([ \t]*)<script( defer)? src="/meta-pixel\.js(\?v=[0-9a-f]+)?"></script>',
                  lambda m: m.group(0) + '\n' + m.group(1) + '<script defer src="/google-ads.js"></script>', html, count=1)


def fix_schema(html, name, state, slug):
    """One shared business record, in a marked block the generator owns. The
    first time through, the page's original hand-written LocalBusiness block
    is replaced by the marker."""
    if SCHEMA_START not in html:
        html = re.sub(r'<script type="application/ld\+json">\s*\{[^<]*"LocalBusiness"[^<]*</script>',
                      SCHEMA_START + '\n' + SCHEMA_END, html, count=1)
        assert SCHEMA_START in html, 'no schema block to replace on ' + slug
    page_url = '%s/%s/' % (SITE, slug)
    crumbs = [('Home', SITE + '/'), ('Service areas', SITE + '/service-areas/'), (name, page_url)]
    block = schema_block(page_url, name, state, crumbs)
    a, b = html.index(SCHEMA_START), html.index(SCHEMA_END) + len(SCHEMA_END)
    return html[:a] + block + html[b:]


def tighten_description(html, name, state):
    return re.sub(r'(<meta name="description" content=")[^"]*(")',
                  lambda m: m.group(1) + description_for(name, state) + m.group(2), html, count=1)


def defer_scripts(html):
    """reviews.js waits for the DOM itself and the pixel is self-contained, so
    neither needs to block the first paint. pricing.js stays blocking: the
    price line and the quote wizard read it at parse time."""
    for f in ('reviews.js', 'meta-pixel.js'):
        html = re.sub(r'<script src="/%s(\?v=[0-9a-f]+)?"></script>' % re.escape(f),
                      lambda m: '<script defer src="/%s%s"></script>' % (f, m.group(1) or ''), html, count=1)
    return html


def upsert_block(html, start, end, block, before_marker='<div class="btns" style="margin-top:26px;">'):
    if start in html and end in html:
        a, b = html.index(start), html.index(end) + len(end)
        return html[:a] + block + html[b:]
    assert before_marker in html, 'no place to put the block'
    return html.replace(before_marker, block + '\n  ' + before_marker, 1)


def style_additions(html):
    if '.areas{' in html:
        return html
    css = ('.areas{font-size:14px;color:#555;line-height:2;}\n'
           '.areas a{white-space:nowrap;}\n'
           '.price{font-size:16px;color:#1a1a1a;background:#F2F7F4;border-left:4px solid #188663;'
           'border-radius:0 10px 10px 0;padding:12px 16px;margin:14px 0 22px;}\n')
    return html.replace('.foot{', css + '.foot{', 1)


def new_page(slug, name, state, zip_, county, big_lots):
    tpl = (ROOT / 'st-peters' / 'index.html').read_text()
    p1, p2 = COPY[slug]
    h = tpl
    h = h.replace('St. Peters, MO', '%s, %s' % (name, state))
    h = h.replace('Pooper Scooper St. Peters', 'Pooper Scooper ' + name)
    h = h.replace('https://www.clpropetservices.com/st-peters/', '%s/%s/' % (SITE, slug))
    h = h.replace('pet waste removal in St. Peters, MO', 'pet waste removal in %s, %s' % (name, state))
    h = h.replace('Pet waste removal in St. Peters:', 'Pet waste removal in %s:' % name)
    h = h.replace('in St. Charles County.', 'in %s.' % county)
    h = h.replace('<span>St. Peters, MO</span>', '<span>%s, %s</span>' % (name, state))
    # the two hand-written paragraphs
    h = re.sub(r'<p class="lead">CL Professional Pet Services is headquartered[^<]*</p>\n  <p class="lead">[^<]*</p>',
               '<p class="lead">%s</p>\n  <p class="lead">%s</p>' % (p1, p2), h, count=1)
    h = h.replace('Get My St. Peters Price Online', 'Get My %s Price Online' % name)
    h = h.replace('Pooper scooper service options in St. Peters', 'Pooper scooper service options in ' + name)
    h = h.replace('What St. Peters-area customers say', 'What %s-area customers say' % name)
    # the brand line in the nav stays St. Peters: that is where the business is
    h = h.replace('<small>Pet Waste Management &middot; %s, %s</small>' % (name, state),
                  '<small>Pet Waste Management &middot; St. Peters, MO</small>')
    h = h.replace('&copy; 2026 CL Professional Pet Services LLC &middot; %s, %s' % (name, state),
                  '&copy; 2026 CL Professional Pet Services LLC &middot; St. Peters, MO')
    assert name in h and 'St. Peters, so' not in h, 'template substitution missed something for ' + slug
    return h


def update_sitemap():
    sm = (ROOT / 'sitemap.xml').read_text()
    changed = False
    for slug in [c[0] for c in CITIES] + [e[0] for e in EXTRA_PAGES]:
        loc = '%s/%s/' % (SITE, slug)
        if loc not in sm:
            entry = '  <url>\n    <loc>%s</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n' % loc
            sm = sm.replace('  <url><loc>%s/accessibility/' % SITE, entry + '  <url><loc>%s/accessibility/' % SITE, 1)
            changed = True
    return sm, changed


def footer_list():
    return ('Serving: ' + ' &middot; '.join(
        '<a href="/%s/">%s</a>' % (slug, name + (' IL' if state == 'IL' else ''))
        for slug, name, state, *_ in CITIES) +
        ' &middot; <a href="/service-areas/"><strong>All areas &amp; ZIP codes</strong></a> &middot; <a href="/commercial/">Commercial &amp; HOA</a> &middot; <a href="/litter-box-exchange/">Litter box exchange</a>')


def shell(title, description, canonical_slug, body, extra_head=''):
    """The chrome every non-home page shares, lifted from the St. Peters page
    so the look is identical, with the body swapped."""
    tpl = (ROOT / 'st-peters' / 'index.html').read_text()
    head = tpl[:tpl.index('<body>')]
    head = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % title, head)
    head = re.sub(r'(<meta name="description" content=")[^"]*(")', lambda m: m.group(1) + description + m.group(2), head)
    head = head.replace('https://www.clpropetservices.com/st-peters/', '%s/%s/' % (SITE, canonical_slug))
    head = re.sub(r'<meta property="og:title" content="[^"]*">', '<meta property="og:title" content="%s">' % title.split(' | CL')[0], head)
    head = re.sub(r'<meta property="og:description" content="[^"]*">', '<meta property="og:description" content="%s">' % description, head)
    head = re.sub(SCHEMA_START + r'[\s\S]*?' + SCHEMA_END, lambda m: extra_head, head)
    nav = tpl[tpl.index('<nav>'):tpl.index('</nav>') + len('</nav>')]
    foot = tpl[tpl.index('<div class="foot">'):]
    return head + '<body>\n' + nav + '\n<div class="wrap">\n' + body + '\n</div>\n' + foot


def first_lead(slug):
    html = (ROOT / slug / 'index.html').read_text()
    m = re.search(r'<p class="lead">([^<]*)</p>', html)
    return m.group(1) if m else ''


def engine_manual_prefixes():
    import json, subprocess
    js = "global.window=global;" + (ROOT / 'pricing.js').read_text() + ";console.log(JSON.stringify(CLPPS_PRICING.manualPrefixes||[]))"
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)

def hub_page():
    import json, subprocess
    js = ("global.window=global;global.CLPPS_TODAY='9999-12-31';" + (ROOT / 'pricing.js').read_text() +
          ";const P=CLPPS_PRICING,il=z=>P.manualPrefixes.indexOf(z.slice(0,3))>=0;const by={};"
          "Object.keys(P.zips).sort().forEach(z=>{const k=il(z)?'Illinois':P.zips[z];(by[k]=by[k]||[]).push(z);});"
          "console.log(JSON.stringify(by))")
    tiers = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
    by_county = {}
    for slug, name, state, zip_, county, big in CITIES:
        by_county.setdefault(county, []).append((slug, name, state))
    order = ['St. Charles County', 'St. Louis County', 'Jefferson County', 'Franklin County', 'Lincoln County', 'Warren County', 'Madison County', 'St. Clair County', 'Monroe County']
    body = ['<h1>Pet Waste Removal Service Areas <span>across the St. Louis metro</span></h1>',
            '<p class="lead">We are based in St. Peters and run scheduled routes through St. Charles, St. Louis, Jefferson, Franklin, Warren and Lincoln counties in Missouri, and across the river through Madison, St. Clair and Monroe counties in Illinois. Every city below has its own page with local prices; every ZIP code we serve is listed underneath.</p>',
            '<div class="btns"><a class="cta big" href="/#quote">Get My Price Online</a><a class="btn2" href="tel:+16363754342">Call (636) 375-4342</a></div>']
    for county in order:
        if county not in by_county: continue
        body.append('<h2>%s</h2>' % county)
        for slug, name, state in by_county[county]:
            blurb = first_lead(slug)
            if len(blurb) > 190: blurb = blurb[:187].rsplit(' ', 1)[0] + '&hellip;'
            body.append('<div class="rev"><p><a href="/%s/"><strong>%s, %s</strong></a> &mdash; %s</p></div>' % (slug, name, state, blurb))
    body.append('<h2>Every ZIP code we serve</h2>')
    body.append('<p class="lead">Type any of these into the <a href="/#quote">quote form</a> and you will see your price on the spot, Missouri or Illinois. A ZIP that is not listed is still in our area if it starts 630, 631, 633, 620 or 622 - it is priced at the Premium rate until it is placed.</p>')
    for key in ('Standard', 'Premium'):
        if tiers.get(key):
            body.append('<h3>%s tier</h3><p class="zips">%s</p>' % (key, ' '.join('<code>%s</code>' % z for z in tiers[key])))
    if tiers.get('Illinois'):
        body.append('<h3>Illinois &mdash; priced by hand</h3><p class="lead">We cross the river, but those routes are thin enough that a table price would more often be wrong than right. Send the form and we email a real quote within one business day.</p><p class="zips">%s</p>' % ' '.join('<code>%s</code>' % z for z in tiers['Illinois']))
    body.append('<div class="btns" style="margin-top:26px;"><a class="cta big" href="/#quote">See My Price in 60 Seconds</a></div>')
    extra = schema_block(SITE + '/service-areas/', crumbs=[('Home', SITE + '/'), ('Service areas', SITE + '/service-areas/')])
    html = shell('Service Areas &amp; ZIP Codes | Pooper Scooper St. Louis Metro | CL Professional Pet Services',
                 'Every city and ZIP code we cover for pooper scooper and pet waste removal across the St. Louis metro, with local prices. Call (636) 375-4342.',
                 'service-areas', '\n'.join(body), extra)
    return html.replace('.foot{', '.zips{line-height:2.2;}\n.zips code{background:#f2f7f4;border:1px solid #e4efe9;border-radius:6px;padding:3px 7px;font-size:13px;margin-right:4px;white-space:nowrap;}\n.rev p a{text-decoration:none;}\n.foot{', 1)


def commercial_prices():
    """Station service prices from pricing.js, so the commercial pages can never
    say something the price list does not."""
    import json, subprocess
    js = ("global.window=global;global.CLPPS_TODAY='9999-12-31';" + (ROOT / 'pricing.js').read_text() +
          ";const C=CLPPS_PRICING.commercial,x=(n,f)=>clppsStations({stations:n,freq:f});"
          "console.log(JSON.stringify({weekly:C.station.weekly,biweekly:C.station.biweekly,min:C.minVisit,roll:C.bagRoll,per:C.bagsPerRoll,"
          "ex6w:x(6,'weekly'),ex4b:x(4,'biweekly'),ex10w:x(10,'weekly')}))")
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)


COMMERCIAL_CSS = ('<style>table.cp{width:100%;min-width:460px;border-collapse:collapse;font-size:15px;}'
                  'table.cp th{background:#0F6E56;color:#fff;text-align:left;padding:10px 12px;font-size:13.5px;}'
                  'table.cp td{padding:11px 12px;border-bottom:1px solid #e8efec;}table.cp td b{color:#0F6E56;}'
                  '.cpw{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #e4efe9;border-radius:12px;margin:8px 0 10px;}'
                  '.cpn{font-size:14.5px;color:#555;margin:0 0 14px;}</style>')


def station_table(P):
    return ('<div class="cpw"><table class="cp"><tr><th>Station service</th><th>Price</th><th>Example</th></tr>'
            '<tr><td><b>Weekly</b></td><td>$%d per station, per visit</td><td>6 stations: $%d a visit, about $%d a month</td></tr>'
            '<tr><td><b>Every other week</b></td><td>$%d per station, per visit</td><td>4 stations: $%d a visit, about $%d a month</td></tr>'
            '</table></div>'
            '<p class="cpn">Every visit: the can emptied, a new liner, the bag dispenser restocked and the ground around the station cleaned. '
            'Visit minimum $%d. Bags are a separate line: supply your own, or we stock them at $%d a roll of %d.</p>'
            % (P['weekly'], P['ex6w']['perVisit'], P['ex6w']['service'], P['biweekly'], P['ex4b']['perVisit'], P['ex4b']['service'], P['min'], P['roll'], P['per']))


# What Jesse approved for the site on 26 Dec 2026: a trial month, no annual contract, payment in 10 to 30 days.
COMMERCIAL_TERMS = ['<h2>Easy to say yes to</h2>',
                    '<ul class="svc">',
                    '<li><strong>Try us for a month</strong> &mdash; a trial month before you commit to anything longer</li>',
                    '<li><strong>No annual contract</strong> &mdash; service is month to month</li>',
                    '<li><strong>Invoiced monthly</strong> &mdash; a simple flat price, with payment terms of 10 to 30 days</li>',
                    '<li><strong>One invoice for several properties</strong> &mdash; built for management companies</li>',
                    '<li><strong>Paperwork on request</strong> &mdash; certificate of insurance, W-9 and a written scope of work</li>',
                    '<li><strong>Proof after every visit</strong> &mdash; a photo and a completion notice you can forward to a board or a regional manager</li>',
                    '</ul>']
COMMERCIAL_CTA = '<div class="btns" style="margin-top:26px;"><a class="cta big" href="/#commercial">Request a Commercial Proposal</a><a class="btn2" href="tel:+16363754342">Call (636) 375-4342</a></div>'
COMMERCIAL_LINKS = ('<p class="lead" style="font-size:15px;">More: <a href="/commercial/">Commercial overview</a> &middot; <a href="/hoa-pet-waste-removal/">HOAs &amp; associations</a> &middot; '
                    '<a href="/apartment-pet-waste-removal/">Apartment communities</a> &middot; <a href="/pet-waste-station-service/">Pet waste station service</a></p>')


def commercial_shell(slug, crumb, title, desc, body):
    extra = schema_block('%s/%s/' % (SITE, slug), crumbs=[('Home', SITE + '/'), ('Commercial & HOA', SITE + '/commercial/')] + ([] if slug == 'commercial' else [(crumb, '%s/%s/' % (SITE, slug))]))
    return shell(title, desc, slug, '\n'.join(body), extra + '\n' + COMMERCIAL_CSS)


def commercial_page():
    P = commercial_prices()
    body = ['<h1>Commercial Pet Waste Removal &amp; Station Service <span>St. Louis metro</span></h1>',
            '<p class="lead">For HOAs, apartment communities, property managers, dog daycares and parks across St. Charles and St. Louis counties. Clean common areas mean fewer resident complaints and grounds people actually use. Station service has a published price; everything else gets a walk of the property and a written proposal within one business day.</p>',
            '<div class="btns"><a class="cta big" href="/#commercial">Request a proposal</a><a class="btn2" href="tel:+16363754342">Call (636) 375-4342</a></div>',
            '<h2>What we do for properties</h2>',
            '<ul class="svc">',
            '<li><strong>Common-area cleanup</strong> &mdash; common ground, trails, dog parks and green space cleaned on a set schedule</li>',
            '<li><strong>Pet waste station service</strong> &mdash; cans emptied, liners replaced, bags restocked, the area around each station cleaned</li>',
            '<li><strong>Station installation</strong> &mdash; new stations placed where residents actually walk</li>',
            '<li><strong>One-time and spring cleanups</strong> &mdash; a full reset after winter or before an inspection, with no commitment</li>',
            '<li><strong>Deodorizing</strong> &mdash; an add-on for dog parks, runs and kennel areas</li>',
            '</ul>',
            '<h2>Pet waste station service pricing</h2>',
            station_table(P),
            '<p class="cpn"><strong>Common-area cleanup</strong> is priced after we walk the property, because acreage, trails and dog traffic all change the job. <strong>Station installation</strong> is quoted per property.</p>'] + COMMERCIAL_TERMS + [
            '<h2>Who we work with</h2>',
            '<ul class="svc">',
            '<li><a href="/hoa-pet-waste-removal/"><strong>HOAs and community associations</strong></a> &mdash; boards and the management companies that serve them</li>',
            '<li><a href="/apartment-pet-waste-removal/"><strong>Apartment communities</strong></a> &mdash; pet-friendly properties, new and established</li>',
            '<li><a href="/pet-waste-station-service/"><strong>Any property with pet waste stations</strong></a> &mdash; serviced on a schedule, with or without cleanup</li>',
            '<li><strong>Dog daycares, boarding, veterinary clinics and parks</strong> &mdash; anywhere dogs and people share the ground</li>',
            '</ul>',
            '<h2>How it works</h2>',
            '<ul class="svc">',
            '<li><strong>Tell us about the property</strong> &mdash; size, number of stations, what is going wrong today</li>',
            '<li><strong>We walk it</strong> &mdash; a real visit and a written proposal with a scope of work, within one business day</li>',
            '<li><strong>Start with a trial month</strong> &mdash; see the work before you decide</li>',
            '<li><strong>Scheduled service with proof</strong> &mdash; the same crew, the same days, a photo after every visit</li>',
            '</ul>',
            '<p class="lead">Residential customers: your price is instant on the <a href="/#quote">quote form</a>.</p>',
            COMMERCIAL_CTA]
    return commercial_shell('commercial', '', 'Commercial Pet Waste Removal | HOAs &amp; Apartments | CL Professional Pet Services',
                            'Commercial pet waste removal and station service for HOAs, apartments and property managers in the St. Louis metro. Station service from $%d a station.' % P['weekly'], body)


def hoa_page():
    P = commercial_prices()
    body = ['<h1>HOA Pet Waste Removal <span>St. Charles &amp; St. Louis counties</span></h1>',
            '<p class="lead">Pet waste on common ground is one of the most common complaints a board hears. We clean common areas, trails and dog parks on a set schedule and keep the stations stocked, so the board and the management company stop hearing about it.</p>',
            '<div class="btns"><a class="cta big" href="/#commercial">Request a proposal</a><a class="btn2" href="tel:+16363754342">Call (636) 375-4342</a></div>',
            '<h2>What an association gets</h2>',
            '<ul class="svc">',
            '<li><strong>Common ground kept clean</strong> &mdash; entrances, trails, retention areas, playground edges and dog parks, on the schedule the community needs</li>',
            '<li><strong>Stations that are never empty</strong> &mdash; bags restocked and cans emptied every visit</li>',
            '<li><strong>Something to show the board</strong> &mdash; a photo and a completion notice after every visit</li>',
            '<li><strong>A flat monthly price</strong> &mdash; easy to put in the annual budget</li>',
            '<li><strong>A spring cleanup to start</strong> &mdash; a one-time reset is the simplest way to see our work</li>',
            '</ul>',
            '<h2>For management companies</h2>',
            '<ul class="svc">',
            '<li><strong>One vendor for every community you manage</strong> &mdash; and one invoice for all of them if you want it that way</li>',
            '<li><strong>Vendor paperwork ready</strong> &mdash; certificate of insurance, W-9 and a written scope of work on request</li>',
            '<li><strong>Complaints answered fast</strong> &mdash; one local contact who picks up the phone</li>',
            '</ul>',
            '<h2>Pricing</h2>',
            station_table(P),
            '<p class="cpn"><strong>Common-area cleanup</strong> is priced after we walk the community, and comes as a flat monthly figure in a written proposal.</p>'] + COMMERCIAL_TERMS + [COMMERCIAL_LINKS, COMMERCIAL_CTA]
    return commercial_shell('hoa-pet-waste-removal', 'HOA pet waste removal', 'HOA Pet Waste Removal | Common Areas &amp; Stations | CL Professional Pet Services',
                            'HOA pet waste removal in St. Charles and St. Louis counties: common areas, trails, dog parks and stations. Flat monthly price, no annual contract.', body)


def apartment_page():
    P = commercial_prices()
    body = ['<h1>Apartment Pet Waste Removal <span>St. Charles &amp; St. Louis counties</span></h1>',
            '<p class="lead">A pet-friendly community stays that way when the grounds are clean. We service the pet waste stations and clean the dog areas and common grounds on a schedule, so your maintenance team can stay on work orders and unit turns.</p>',
            '<div class="btns"><a class="cta big" href="/#commercial">Request a proposal</a><a class="btn2" href="tel:+16363754342">Call (636) 375-4342</a></div>',
            '<h2>What a community gets</h2>',
            '<ul class="svc">',
            '<li><strong>Stations serviced on a schedule</strong> &mdash; they do not get skipped when the maintenance team is busy</li>',
            '<li><strong>Dog parks and pet areas cleaned</strong> &mdash; the places residents and prospects see on a tour</li>',
            '<li><strong>Grounds cleanup</strong> &mdash; along buildings, walking paths and green space</li>',
            '<li><strong>New communities</strong> &mdash; stations installed and serviced from the day you open</li>',
            '<li><strong>Proof for the regional office</strong> &mdash; a photo and a completion notice after every visit</li>',
            '</ul>',
            '<h2>Pricing</h2>',
            station_table(P),
            '<p class="cpn"><strong>Grounds and dog-park cleanup</strong> is priced after we walk the community. <strong>Station installation</strong> is quoted per property.</p>'] + COMMERCIAL_TERMS + [COMMERCIAL_LINKS, COMMERCIAL_CTA]
    return commercial_shell('apartment-pet-waste-removal', 'Apartment pet waste removal', 'Apartment Pet Waste Removal &amp; Station Service | CL Professional Pet Services',
                            'Pet waste station service and grounds cleanup for apartment communities in St. Charles and St. Louis counties. From $%d a station, no annual contract.' % P['weekly'], body)


def station_page():
    P = commercial_prices()
    body = ['<h1>Pet Waste Station Service <span>St. Louis metro</span></h1>',
            '<p class="lead">A station with no bags and an overflowing can is worse than no station. We keep every station on your property stocked, emptied and clean on a set schedule, weekly or every other week.</p>',
            '<div class="btns"><a class="cta big" href="/#commercial">Request a proposal</a><a class="btn2" href="tel:+16363754342">Call (636) 375-4342</a></div>',
            '<h2>What every visit includes</h2>',
            '<ul class="svc">',
            '<li><strong>The can emptied</strong> and the waste hauled away with us</li>',
            '<li><strong>A new can liner</strong></li>',
            '<li><strong>The bag dispenser restocked</strong></li>',
            '<li><strong>The ground around the station cleaned</strong></li>',
            '<li><strong>A photo</strong> when the visit is done</li>',
            '</ul>',
            '<h2>Station service pricing</h2>',
            station_table(P),
            '<h2>Bags</h2>',
            '<p class="cpn">Bags are billed separately so you only pay for what your residents use. Supply your own and we will stock them, or we bring them at $%d a roll of %d.</p>' % (P['roll'], P['per']),
            '<h2>Need stations installed?</h2>',
            '<p class="cpn">We install new pet waste stations and can advise on where they will get used. Installation is quoted per property after we see it.</p>',
            '<h2>Add common-area cleanup</h2>',
            '<p class="cpn">Most properties pair station service with a cleanup of the common ground or dog park on the same visit. That part is priced after we walk the property.</p>'] + COMMERCIAL_TERMS + [COMMERCIAL_LINKS, COMMERCIAL_CTA]
    return commercial_shell('pet-waste-station-service', 'Pet waste station service', 'Pet Waste Station Service &amp; Installation | CL Professional Pet Services',
                            'Pet waste station service in the St. Louis metro: cans emptied, liners replaced, bags restocked. $%d a station weekly, $%d every other week.' % (P['weekly'], P['biweekly']), body)


def run(check=False):
    problems, wrote = [], []
    for slug, name, state, zip_, county, big in CITIES:
        path = ROOT / slug / 'index.html'
        if not path.exists():
            if check:
                problems.append('%s: no page' % slug); continue
            path.parent.mkdir(exist_ok=True)
            html = new_page(slug, name, state, zip_, county, big)
        else:
            html = path.read_text()
        out = html
        out = ensure_pricing_script(out)
        out = ensure_ads_script(out)
        out = live_reviews(out)
        out = defer_scripts(out)
        out = style_additions(out)
        out = fix_schema(out, name, state, slug)
        out = tighten_description(out, name, state)
        out = upsert_block(out, PRICE_START, PRICE_END, price_block(slug, name, state, zip_, county, big),
                           before_marker='<h2>Pooper scooper service options')
        out = upsert_block(out, AREAS_START, AREAS_END, areas_block(slug))
        out = litter_line(out)
        if out != html or not path.exists():
            if check:
                problems.append('%s: out of step' % slug)
            else:
                path.write_text(out); wrote.append(slug)
    home_p = ROOT / 'index.html'
    home = home_p.read_text()
    if SCHEMA_START in home:
        a, b = home.index(SCHEMA_START), home.index(SCHEMA_END) + len(SCHEMA_END)
        new_home = home[:a] + schema_block(SITE + '/') + home[b:]
        if new_home != home:
            if check: problems.append('index.html: business schema out of step')
            else: home_p.write_text(new_home); wrote.append('index.html schema')
    for slug, builder in (('service-areas', hub_page), ('commercial', commercial_page), ('hoa-pet-waste-removal', hoa_page),
                          ('apartment-pet-waste-removal', apartment_page), ('pet-waste-station-service', station_page)):
        path = ROOT / slug / 'index.html'
        want = builder()
        have = path.read_text() if path.exists() else None
        if want != have:
            if check: problems.append('%s: out of step' % slug)
            else: path.parent.mkdir(exist_ok=True); path.write_text(want); wrote.append(slug)
    sm, sm_changed = update_sitemap()
    if sm_changed:
        if check: problems.append('sitemap.xml: missing a city')
        else: (ROOT / 'sitemap.xml').write_text(sm); wrote.append('sitemap.xml')
    home = (ROOT / 'index.html').read_text()
    home = home_p.read_text()
    new_home = re.sub(r'Serving: (<a href="/[a-z-]+/">(?:<strong>)?[^<]*(?:</strong>)?</a>(?: &middot; )?)+', footer_list(), home, count=1)
    if new_home != home:
        if check: problems.append('index.html: footer list out of step')
        else: (ROOT / 'index.html').write_text(new_home); wrote.append('index.html footer')
    if check:
        if problems:
            print('\n'.join('  ' + p for p in problems)); print('\nFAIL - run: python3 tools/city-pages.py'); sys.exit(1)
        print('PASS - every city page, the sitemap and the home footer agree with the city list'); return
    print('wrote: ' + (', '.join(wrote) if wrote else 'nothing (already in step)'))


if __name__ == '__main__':
    run(check='--check' in sys.argv)
