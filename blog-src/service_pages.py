#!/usr/bin/env python3
"""
Builds the keyword landing pages (flyer design, logo and brand identity, video
editing, social media design) in the site's root folder.

They use about.html as the template, like the blog does, so the header, menu and
footer always match the rest of the site. Run it again after changing the header
or footer, or after editing the text below:

    python3 blog-src/service_pages.py

Only facts that are already on the site are used here: the services, the tools
named on the Services page, and projects that exist in the portfolio. No prices,
clients, durations or results are invented.
"""
import importlib.util
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("blogbuild", HERE / "build.py")
bb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bb)

ROOT, SITE, esc = bb.ROOT, bb.SITE, bb.esc

FAQ_COMMON = [
    ("How much does it cost?",
     "Every project is quoted individually, based on what you need: the scope, the rounds of revisions, the timeline and any licensed materials. "
     "Tell me about your project through the contact form or WhatsApp and I'll send you a quote."),
    ("How many revisions are included?",
     "The rounds of revisions we agree in your quote are included in the price. Changes beyond that, or a change of direction after approval, "
     "count as extra work and I'll quote them before starting."),
    ("Who owns the final work?",
     "Once the project is paid for in full, you receive the rights to use the final delivered work for the purposes we agreed. "
     "Source files, sketches and unused ideas stay with me unless we agree otherwise in writing."),
]

PAGES = [
    {
        "file": "flyer-design-accra.html",
        "title": "Flyer & Poster Design in Accra, Ghana | Kobby",
        "h1": "Flyer &amp; poster design in Accra, Ghana",
        "desc": "Flyer and poster design in Accra, Ghana for events, church services, food businesses, fashion and promotions. Print-ready and social-ready files from Kobby.",
        "sub": "Print and digital flyers and posters for events, launches and promotions, designed to be noticed from across the street and on a phone screen.",
        "service": "Flyer and poster design",
        "facts": [("Service", "Flyer &amp; poster design"), ("Based in", "Accra, Ghana"), ("Used for", "Print and social media"), ("Pricing", "Quoted per project")],
        "body": """
<h2>Flyers that get read</h2>
<p>A good flyer does one job: it makes a stranger stop, understand the offer in a few seconds and know what to do next. I design flyers and posters for businesses, churches, events and creators in Accra and across Ghana, with a clear focal point, readable type and your contact details placed where people will actually find them.</p>

<h2>What I design</h2>
<ul>
<li>Event and programme flyers, including church services and special days</li>
<li>Promotional flyers and posters for products, menus, wholesale offers and launches</li>
<li>Banners and large-format posters</li>
<li>Social media versions of the same design, sized for your feed and stories</li>
</ul>

<h2>Examples from my portfolio</h2>
<p>These are real projects. Open one to see the brief, the direction and the result:</p>
<ul>
<li><a href="project.html?slug=rcc-ogbojo-easter-sunday-flyer">RCC Ogbojo Easter Sunday Service Flyer</a></li>
<li><a href="project.html?slug=juvie-juice-flyer">Juvie Juice Flyer</a></li>
<li><a href="project.html?slug=premium-rolls-wholesale-flyer">Premium Rolls &amp; Mosas Wholesale Flyer</a></li>
<li><a href="project.html?slug=jessies-cakery-banana-cakes-flyer">Jessie's Cakery Banana Cakes Flyer</a></li>
<li><a href="project.html?slug=king-wizzino-banner">King Wizzino Ventures Banner</a></li>
</ul>
<p>The full set is on the <a href="portfolio.html">portfolio page</a>.</p>

<h2>What I need from you</h2>
<p>Tell me what the flyer is for, who it is aimed at and when you need it. Send the text, your logo, any photos and your contact details. The clearer the brief, the fewer rounds of changes you will need. Before work starts we agree the details in writing, and you receive the final files in the formats we agreed, such as print or web.</p>
""",
        "faq": FAQ_COMMON + [("What file formats will I get?",
                              "We agree the formats in your quote, based on where the work will be used, such as print, web or social media.")],
    },
    {
        "file": "logo-and-brand-identity-accra.html",
        "title": "Logo & Brand Identity Design in Accra, Ghana | Kobby",
        "h1": "Logo &amp; brand identity design in Accra, Ghana",
        "desc": "Logo and brand identity design in Accra, Ghana: logos, colour systems and brand guidelines for businesses that want to look consistent and professional.",
        "sub": "Logos, colour systems, brand guidelines and complete identities built to grow with your business.",
        "service": "Logo and brand identity design",
        "facts": [("Service", "Logo &amp; brand identity"), ("Based in", "Accra, Ghana"), ("You receive", "Files in agreed formats"), ("Pricing", "Quoted per project")],
        "body": """
<h2>More than a logo</h2>
<p>A logo is one piece of a brand. A brand identity is the whole system that makes your business recognisable: the logo, the colours, the typography, and the rules for using them on your flyers, packaging, social media and website. I design identities for businesses in Accra and across Ghana, so that everything you publish looks like it comes from the same company.</p>

<h2>What a brand identity can include</h2>
<ul>
<li>Logo and logo variations for light and dark backgrounds</li>
<li>Colour palette and typography</li>
<li>Brand guidelines that show how to use them</li>
<li>Matching designs such as flyers, social media templates and menus</li>
</ul>
<p>What goes into your project depends on what you need. We agree it in writing before work starts. The blog post <a href="blog/what-a-brand-identity-includes.html">What a brand identity actually includes</a> explains each part in plain language.</p>

<h2>Example from my portfolio</h2>
<p>See the <a href="project.html?slug=dunu-cuisine-brand-identity">Dunu Cuisine Brand Identity</a> project for the brief, the creative direction and the result.</p>

<h2>How it works</h2>
<p>You tell me about the business, who it serves and how you want it to feel. I explore ideas and share a creative direction for your feedback before going deeper, then refine the chosen direction through the agreed rounds of revisions. When the project is paid for in full, you receive the final files and the rights to use them for the purposes we agreed. The full process is on the <a href="services.html#process">Services page</a>.</p>
""",
        "faq": FAQ_COMMON + [("What file formats will I get?",
                              "We agree the formats in your quote, based on where the work will be used. The blog post on logo file formats explains which format suits which use.")],
    },
    {
        "file": "video-editing-accra.html",
        "title": "Video Editing Services in Accra, Ghana | Kobby",
        "h1": "Video editing in Accra, Ghana",
        "desc": "Video editing in Accra, Ghana: cuts, transitions, sound and pacing in Premiere Pro and DaVinci Resolve for brands, events and creators. Ask Kobby for a quote.",
        "sub": "Cuts, transitions, sound and pacing in Premiere Pro and DaVinci Resolve: polished video content for brands, events and creators.",
        "service": "Video editing",
        "facts": [("Service", "Video editing"), ("Based in", "Accra, Ghana"), ("Tools", "Premiere Pro, DaVinci Resolve"), ("Pricing", "Quoted per project")],
        "body": """
<h2>Video that holds attention</h2>
<p>Good editing is mostly invisible. The cuts land where the viewer expects them, the sound is clean and the pace matches the message. I edit video for brands, events and creators in Accra and across Ghana, using Premiere Pro and DaVinci Resolve.</p>

<h2>What I can edit</h2>
<ul>
<li>Brand and promotional videos</li>
<li>Event highlights</li>
<li>Short videos for social media</li>
<li>Videos with motion graphics, such as animated logos and title sequences</li>
</ul>
<p>I also offer <a href="services.html">motion graphics and photo editing</a>, so a video, its graphics and its thumbnails can all come from one person.</p>

<h2>Learn how I think about editing</h2>
<p>My blog explains the craft in plain language: <a href="blog/pacing-and-rhythm-in-video-editing.html">pacing and rhythm in video editing</a> and <a href="blog/six-video-cuts-every-beginner-should-know.html">six video cuts every beginner editor should know</a>.</p>

<h2>What I need from you</h2>
<p>Send the footage, any music or logo files, and a short note on what the video is for, where it will be shown and when you need it. Before work starts we agree the details in writing: what I will make, the timeline, the price, the rounds of revisions and how payment works.</p>
""",
        "faq": FAQ_COMMON + [("How long will my project take?",
                              "It depends on the project. We agree the timeline in writing before work starts.")],
    },
    {
        "file": "social-media-design-accra.html",
        "title": "Social Media Design in Accra, Ghana | Kobby",
        "h1": "Social media design in Accra, Ghana",
        "desc": "Social media design in Accra, Ghana: feed layouts, campaign graphics and content templates that keep your brand consistent. Get a quote from Kobby.",
        "sub": "Feed layouts, campaign graphics and content templates that keep your brand consistent and engaging.",
        "service": "Social media design",
        "facts": [("Service", "Social media design"), ("Based in", "Accra, Ghana"), ("Platforms", "Instagram, Facebook, TikTok and more"), ("Pricing", "Quoted per project")],
        "body": """
<h2>A feed that looks like one brand</h2>
<p>People decide in a second whether your page looks trustworthy. Consistent colours, type and layouts make a business look established, even when posts are made quickly. I design social media graphics and templates for businesses and creators in Accra and across Ghana, so each post looks like it belongs.</p>

<h2>What I design</h2>
<ul>
<li>Feed layouts and campaign graphics</li>
<li>Reusable content templates you can update yourself</li>
<li>Promotional posts, announcements and event graphics</li>
<li>Motion pieces for stories and reels, through my <a href="services.html">motion graphics service</a></li>
</ul>

<h2>Get the sizes right</h2>
<p>Every platform crops images differently. My blog post on <a href="blog/social-media-image-sizes-and-safe-zones.html">social media image sizes and safe zones</a> explains how to keep text and faces inside the visible area.</p>

<h2>Start with your brand</h2>
<p>If you don't have a logo, colours or fonts yet, it's best to start with a <a href="logo-and-brand-identity-accra.html">brand identity</a>, so every post builds on the same foundation. See the <a href="portfolio.html">portfolio</a> for design work I've made.</p>
""",
        "faq": FAQ_COMMON,
    },
]


def build():
    src = (ROOT / "about.html").read_text(encoding="utf-8")
    head, rest = src.split('<main id="pageContent">', 1)
    _, tail = rest.split("</main>", 1)

    for p in PAGES:
        url = SITE + p["file"]
        crumbs = {
            "@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE},
                {"@type": "ListItem", "position": 2, "name": "Services", "item": SITE + "services.html"},
                {"@type": "ListItem", "position": 3, "name": p["service"], "item": url},
            ],
        }
        service = {
            "@context": "https://schema.org", "@type": "Service",
            "name": p["service"], "serviceType": p["service"],
            "description": p["desc"], "url": url,
            "provider": {"@type": "Person", "@id": SITE + "#person", "name": "Elorm Kwabena Delight Brown", "alternateName": "Kobby", "url": SITE},
            "areaServed": [{"@type": "City", "name": "Accra"}, {"@type": "Country", "name": "Ghana"}],
        }
        ld = "".join(
            '  <script type="application/ld+json">\n' + json.dumps(d, indent=2, ensure_ascii=False) + "\n  </script>\n"
            for d in (service, crumbs)
        )
        h = bb.make_head(head, title=p["title"], desc=p["desc"], url=url, page="services", og_type="website", extra_head=ld.rstrip("\n"))

        facts = "".join(
            f'          <div class="case-meta-item"><span class="case-meta-label">{k}</span><span class="case-meta-value">{v}</span></div>\n'
            for k, v in p["facts"]
        )
        faq = "".join(f"<h3>{esc(q)}</h3>\n<p>{esc(a)}</p>\n" for q, a in p["faq"])
        main = f'''<main id="pageContent">

    <section class="page-hero">
      <p class="post-kicker" data-reveal><a href="services.html">← Services</a></p>
      <h1 class="page-title post-h1" data-reveal>{p["h1"]}</h1>
      <p class="page-sub" data-reveal>{p["sub"]}</p>
    </section>

    <div class="case-body">
      <article class="post-layout">
        <aside class="post-aside" data-reveal>
{facts}        </aside>
        <div class="prose">
{p["body"].strip()}

<h2>Frequently asked questions</h2>
{faq}        </div>
      </article>
    </div>

    <section class="section cta-strip">
      <p class="statement-text" data-reveal>Have a project in mind? <em>Let's talk.</em></p>
      <a class="btn-outline" href="contact.html" data-reveal>Request a quote</a>
    </section>

  '''
        (ROOT / p["file"]).write_text(h + main + "</main>" + tail, encoding="utf-8")
        print("wrote", p["file"])


if __name__ == "__main__":
    build()
