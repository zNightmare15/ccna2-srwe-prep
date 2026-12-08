import concurrent.futures
import hashlib
import json
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup, Tag

sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT_DIR / "public"
IMAGES_DIR = PUBLIC_DIR / "images" / "questions"
DATA_DIR = PUBLIC_DIR / "data"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
}

COURSES = [
    {
        "courseId": "ccna2",
        "code": "CCNA 2 // SRWE v7.0",
        "shortCode": "CCNA 2 (SRWE)",
        "courseTitle": "Cisco NetAcad CCNA 2 v7.0 — Switching, Routing, and Wireless Essentials (SRWE)",
        "kicker": "CISCO NETACAD // SWITCHING, ROUTING & WIRELESS ESSENTIALS",
        "heading": "CCNA 2 v7.0 Final Exam Bank",
        "url": "https://itexamanswers.net/ccna-2-v7-0-final-exam-answers-full-switching-routing-and-wireless-essentials.html",
        "outFile": "ccna2-bank.json",
        "moduleNames": {
            "1": "Basic Device Configuration",
            "2": "Switching Concepts",
            "3": "VLANs",
            "4": "Inter-VLAN Routing",
            "5": "STP Concepts",
            "6": "EtherChannel",
            "7": "DHCPv4",
            "8": "SLAAC & DHCPv6",
            "9": "FHRP Concepts",
            "10": "LAN Security Concepts",
            "11": "Switch Security Configuration",
            "12": "WLAN Concepts",
            "13": "WLAN Configuration",
            "14": "Routing Concepts",
            "15": "IP Static Routing",
            "16": "Troubleshoot Static & Default Routes",
        },
        "moduleGroups": [
            {
                "id": "srwe-block-1-4",
                "title": "Modules 1 – 4: Switching Concepts, VLANs, and Inter-VLAN Routing",
                "shortTitle": "Modules 1–4: VLANs & Inter-VLAN",
                "category": "module-group",
                "modules": [1, 2, 3, 4],
            },
            {
                "id": "srwe-block-5-6",
                "title": "Modules 5 – 6: Redundant Networks (STP & EtherChannel)",
                "shortTitle": "Modules 5–6: STP & EtherChannel",
                "category": "module-group",
                "modules": [5, 6],
            },
            {
                "id": "srwe-block-7-9",
                "title": "Modules 7 – 9: Available and Reliable Networks (DHCPv4, DHCPv6 & FHRP)",
                "shortTitle": "Modules 7–9: DHCP & FHRP",
                "category": "module-group",
                "modules": [7, 8, 9],
            },
            {
                "id": "srwe-block-10-13",
                "title": "Modules 10 – 13: L2 Security and WLANs",
                "shortTitle": "Modules 10–13: L2 Security & WLANs",
                "category": "module-group",
                "modules": [10, 11, 12, 13],
            },
            {
                "id": "srwe-block-14-16",
                "title": "Modules 14 – 16: Routing Concepts and IP Static Routing",
                "shortTitle": "Modules 14–16: Static Routing",
                "category": "module-group",
                "modules": [14, 15, 16],
            },
        ],
    },
    {
        "courseId": "ccna3",
        "code": "CCNA 3 // ENSA v7.0",
        "shortCode": "CCNA 3 (ENSA)",
        "courseTitle": "Cisco NetAcad CCNA 3 v7.0 — Enterprise Networking, Security, and Automation (ENSA)",
        "kicker": "CISCO NETACAD // ENTERPRISE NETWORKING, SECURITY & AUTOMATION",
        "heading": "CCNA 3 v7.0 Final Exam Bank",
        "url": "https://itexamanswers.net/ccna-3-v7-0-final-exam-answers-full-enterprise-networking-security-and-automation.html",
        "outFile": "ccna3-bank.json",
        "moduleNames": {
            "1": "Single-Area OSPFv2 Concepts",
            "2": "Single-Area OSPFv2 Configuration",
            "3": "Network Security Concepts",
            "4": "ACL Concepts",
            "5": "ACLs for IPv4 Configuration",
            "6": "NAT for IPv4",
            "7": "WAN Concepts",
            "8": "VPN and IPsec Concepts",
            "9": "QoS Concepts",
            "10": "Network Management",
            "11": "Network Design",
            "12": "Network Troubleshooting",
            "13": "Network Virtualization",
            "14": "Network Automation",
        },
        "moduleGroups": [
            {
                "id": "ensa-block-1-2",
                "title": "Modules 1 – 2: OSPF Concepts and Configuration",
                "shortTitle": "Modules 1–2: Single-Area OSPF",
                "category": "module-group",
                "modules": [1, 2],
            },
            {
                "id": "ensa-block-3-5",
                "title": "Modules 3 – 5: Network Security and ACL Configuration",
                "shortTitle": "Modules 3–5: Security & ACLs",
                "category": "module-group",
                "modules": [3, 4, 5],
            },
            {
                "id": "ensa-block-6-8",
                "title": "Modules 6 – 8: NAT, WAN Concepts, and VPN/IPsec",
                "shortTitle": "Modules 6–8: NAT, WAN & VPN",
                "category": "module-group",
                "modules": [6, 7, 8],
            },
            {
                "id": "ensa-block-9-12",
                "title": "Modules 9 – 12: Optimize, Monitor, and Troubleshoot Networks",
                "shortTitle": "Modules 9–12: QoS, Mgmt & Troubleshoot",
                "category": "module-group",
                "modules": [9, 10, 11, 12],
            },
            {
                "id": "ensa-block-13-14",
                "title": "Modules 13 – 14: Emerging Network Technologies (Virtualization & Automation)",
                "shortTitle": "Modules 13–14: Virtualization & Automation",
                "category": "module-group",
                "modules": [13, 14],
            },
        ],
    },
]

QUESTION_START_RE = re.compile(r"^\s*(\d+)\.\s+(.+)", re.S)
CASE_LABEL_RE = re.compile(r"^\s*(Case\s+\d+(?:\s*\([^)]+\))?|Other\s+case)\s*:?\s*$", re.I)
TOPIC_MODULE_RE = re.compile(r"Topic\s+(\d+)\.\d+", re.I)

# Verified Cisco NetAcad SRWE v7.0 & ENSA v7.0 matching definitions
CURATED_MATCHING_OVERRIDES: dict[str, list[dict]] = {
    # CCNA 2 SRWE
    "match the forwarding characteristic to its type": [
        {
            "pairs": [
                ("appropriate for high performance computing applications", "cut-through"),
                ("error checking before forwarding", "store-and-forward"),
                ("forwarding process can begin after receiving the destination address", "cut-through"),
                ("forwarding process only begins after receiving the entire frame", "store-and-forward"),
                ("may forward invalid frames", "cut-through"),
                ("only forwards valid frames", "store-and-forward"),
            ],
            "distractors": [],
        }
    ],
    "match the link state to the interface and protocol status": [
        {
            "pairs": [
                ("Layer 1 problem", "down/down"),
                ("Layer 2 problem", "up/down"),
                ("Disabled", "administratively down"),
                ("Operational", "up/up"),
            ],
            "distractors": [],
        }
    ],
    "match the description to the correct vlan type": [
        {
            "pairs": [
                ("Native VLAN", "Carries untagged traffic"),
                (
                    "Management VLAN",
                    "An IP address and subnet mask are assigned to this VLAN, allowing the switch to be accessed by HTTP, Telnet, SSH, or SNMP",
                ),
                (
                    "Default VLAN",
                    "All switch ports are assigned to this VLAN after initial bootup of the switch",
                ),
                ("Data VLANs", "Configured to carry user generated traffic"),
            ],
            "distractors": [],
        }
    ],
    "match the step to each switch boot sequence description": [
        {
            "pairs": [
                ("step 1", "execute POST"),
                ("step 2", "load the boot loader from ROM"),
                ("step 3", "perform low-level CPU initialization"),
                ("step 4", "flash file system initialization"),
                ("step 5", "load the IOS"),
                ("step 6", "transfer switch control to the IOS"),
            ],
            "distractors": ["enter global configuration mode"],
        }
    ],
    "match the purpose with its dhcp message type": [
        {
            "pairs": [
                ("DHCPDISCOVER", "A message that is used to locate any available DHCP server on a network"),
                ("DHCPOFFER", "A message that is used to suggest a lease to a client"),
                (
                    "DHCPREQUEST",
                    "A message that is used to identify the explicit server and lease offer to accept",
                ),
                ("DHCPACK", "A message that is used to acknowledge that the lease is successful"),
            ],
            "distractors": ["DHCPNAK"],
        }
    ],
    "match each dhcp message type with its description": [
        {
            "pairs": [
                ("a client initiating a message to find a DHCP server", "DHCPDISCOVER"),
                ("a DHCP server responding to the initial request by a client", "DHCPOFFER"),
                ("the client accepting the IP address provided by the DHCP server", "DHCPREQUEST"),
                ("the DHCP server confirming that the lease has been accepted", "DHCPACK"),
            ],
            "distractors": [],
        }
    ],
    "match the dhcp message types to the order of the dhcpv4 process": [
        {
            "pairs": [
                ("Step 1", "DHCPDISCOVER"),
                ("Step 2", "DHCPOFFER"),
                ("Step 3", "DHCPREQUEST"),
                ("Step 4", "DHCPACK"),
            ],
            "distractors": ["DHCPREPLY", "DHCPINFORMATION-REQUEST"],
        }
    ],
    "match the step number to the sequence of stages that occur during the hsrp failover process": [
        {
            "pairs": [
                ("Step 1", "The forwarding router fails."),
                ("Step 2", "The standby router stops seeing hello messages from the forwarding router."),
                (
                    "Step 3",
                    "The standby router assumes the role of the forwarding router using both the IP and MAC addresses of the virtual router.",
                ),
            ],
            "distractors": [],
        }
    ],
    # CCNA 3 ENSA
    "match the type of wan device or service to the description": [
        {
            "pairs": [
                (
                    "CPE",
                    "devices and inside wiring that are located on the enterprise edge and connect to a carrier link",
                ),
                (
                    "DCE",
                    "devices that provide an interface for customers to connect to within the WAN cloud",
                ),
                (
                    "DTE",
                    "customer devices that pass the data from a customer network for transmission over the WAN",
                ),
                (
                    "local loop",
                    "a physical connection from the customer to the service provider POP",
                ),
            ],
            "distractors": [],
        }
    ],
    "match the http method with the restful operation": [
        {
            "pairs": [
                ("POST", "Create"),
                ("GET", "Read"),
                ("PUT/PATCH", "Update / Replace / Modify"),
                ("DELETE", "Delete"),
            ],
            "distractors": [],
        }
    ],
    "match the term to the web link": [
        {
            "pairs": [
                ("protocol", "http"),
                ("Uniform Resource Name (URN)", "www.buycarsfromus.com/2020models/ford/suv.html"),
                (
                    "Uniform Resource Locator (URL)",
                    "http://www.buycarsfromus.com/2020models/ford/suv.html",
                ),
                (
                    "Uniform Resource Identifier (URI)",
                    "http://www.buycarsfromus.com/2020models/ford/suv.html#Escape",
                ),
                ("fragment", "#Escape"),
            ],
            "distractors": [],
        }
    ],
    "match the functions to the corresponding layers": [
        {
            "pairs": [
                ("provides network access to the user", "access layer"),
                ("represents the network edge", "access layer"),
                ("implements network access policy", "distribution layer"),
                ("establishes Layer 3 routing boundaries", "distribution layer"),
                ("provides high-speed backbone connectivity", "core layer"),
                ("functions as an aggregator for all the campus blocks", "core layer"),
            ],
            "distractors": [],
        }
    ],
    "match each component of a wan connection to its description": [
        {
            "label": "Case 1",
            "pairs": [
                ("devices that put data on the local loop", "data communications equipment"),
                (
                    "devices and inside wiring located on the enterprise edge and which connect to a carrier link",
                    "customer premises equipment",
                ),
                (
                    "a point that is established in a building or complex to separate customer equipment from service provider equipment",
                    "demarcation point",
                ),
                (
                    "customer devices that pass the data from a customer network or host computer for transmission over the WAN",
                    "data terminal equipment",
                ),
            ],
            "distractors": [],
        },
        {
            "label": "Case 2",
            "pairs": [
                ("device that is used to communicate with the provider", "data communications equipment"),
                (
                    "devices and inside wiring located on the enterprise edge owned or leased from service provider",
                    "customer premises equipment",
                ),
                (
                    "a point that is established in a building or complex to separate customer equipment from service provider equipment",
                    "demarcation point",
                ),
                (
                    "device that connects LANs to the WAN communication device",
                    "data terminal equipment",
                ),
            ],
            "distractors": [],
        },
    ],
    "match the restful api method to crud function": [
        {
            "pairs": [
                ("READ", "GET"),
                ("CREATE", "POST"),
                ("DELETE", "DELETE"),
                ("UPDATE", "PUT/PATCH"),
            ],
            "distractors": [],
        }
    ],
}


def clean_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def block_for_module(module_groups: list[dict], mod_num: int) -> dict:
    for grp in module_groups:
        if mod_num in grp["modules"]:
            return grp
    return module_groups[-1]


def extract_best_image_url(img: Tag, page_url: str) -> str | None:
    width_attr = img.get("width")
    if width_attr and str(width_attr).isdigit() and int(width_attr) <= 28:
        return None

    parent = img.parent
    if isinstance(parent, Tag) and parent.name == "a":
        href = parent.get("href", "")
        if "/wp-content/uploads/" in href and re.search(
            r"\.(png|jpe?g|gif|webp)(\?.*)?$", href, re.I
        ):
            return urljoin(page_url, href)

    best_url = None
    best_width = -1
    srcset = img.get("srcset") or img.get("data-srcset") or ""
    if srcset:
        for part in srcset.split(","):
            tokens = part.strip().split()
            if not tokens:
                continue
            u = tokens[0]
            w = 0
            if len(tokens) > 1 and tokens[1].endswith("w") and tokens[1][:-1].isdigit():
                w = int(tokens[1][:-1])
            if w > best_width and "/wp-content/uploads/" in u:
                best_width = w
                best_url = u

    if not best_url:
        raw_src = img.get("src") or img.get("data-lazy-src") or img.get("data-src") or ""
        if "/wp-content/uploads/" in raw_src:
            best_url = raw_src

    if not best_url:
        return None
    return urljoin(page_url, best_url)


def image_local_relpath(remote_url: str) -> tuple[str, Path]:
    parsed = urlparse(remote_url)
    ext = os.path.splitext(parsed.path)[1].lower()
    if ext not in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"):
        ext = ".png"
    digest = hashlib.sha1(remote_url.encode("utf-8")).hexdigest()[:14]
    base_slug = re.sub(
        r"[^a-zA-Z0-9_-]+", "-", os.path.splitext(os.path.basename(parsed.path))[0]
    )[:40].strip("-")
    filename = f"{base_slug}-{digest}{ext}" if base_slug else f"img-{digest}{ext}"
    return f"./images/questions/{filename}", IMAGES_DIR / filename


def strip_noise(container: Tag) -> None:
    for msg_div in list(container.select("p div.message_box")):
        top_p = msg_div.find_parent("p")
        if top_p:
            top_p.insert_after(msg_div.extract())

    noise_selectors = [
        "script",
        "style",
        "iframe",
        "ins",
        "noscript",
        ".fs-iai",
        ".topad",
        ".bottomad",
        ".ai-viewports",
        ".code-block",
        ".message_box.announce",
        ".wp-post-nav-shortcode",
        ".related-posts",
        ".post-navigation",
        "#ftwp-container",
        ".ca-copy-btn",
        ".cbc-copy-button",
        ".cbc-code-bar",
        "[id*='freestar']",
        "[id*='google_ads']",
        ".google-anno-skip",
        ".wpd-inline-icon-wrapper",
    ]
    for sel in noise_selectors:
        for node in container.select(sel):
            node.decompose()


def parse_table_element(tbl: Tag) -> dict | None:
    headers: list[str] = []
    rows: list[list[str]] = []
    thead = tbl.find("thead")
    if thead:
        headers = [
            clean_whitespace(th.get_text(" ", strip=True))
            for th in thead.find_all(["th", "td"])
        ]
    for tr in tbl.find_all("tr"):
        if thead and tr.find_parent("thead"):
            continue
        ths = tr.find_all("th")
        if ths and not headers and not rows:
            headers = [clean_whitespace(th.get_text(" ", strip=True)) for th in ths]
            continue
        cells = [
            clean_whitespace(td.get_text(" ", strip=True))
            for td in tr.find_all(["td", "th"])
        ]
        if any(cells):
            rows.append(cells)
    if not headers and not rows:
        return None
    return {"type": "table", "headers": headers, "rows": rows}


def is_red_correct(node: Tag) -> bool:
    if "correct_answer" in (node.get("class") or []):
        return True
    if node.select_one(".correct_answer"):
        return True
    for span in node.find_all(["span", "strong", "b", "font"]):
        style = (span.get("style") or "").lower().replace(" ", "")
        color_attr = (span.get("color") or "").lower()
        if any(
            c in style
            for c in ("color:#ff0000", "color:red", "color:rgb(255,0,0)", "color:#f00")
        ) or color_attr in ("red", "#ff0000"):
            return True
    return False


def infer_required_selections(prompt: str, correct_count: int) -> int:
    low = prompt.lower()
    if "choose two" in low or "select two" in low:
        return max(2, correct_count) if correct_count > 0 else 2
    if "choose three" in low or "select three" in low:
        return max(3, correct_count) if correct_count > 0 else 3
    if "choose four" in low or "select four" in low:
        return max(4, correct_count) if correct_count > 0 else 4
    return max(1, correct_count)


def parse_course_final(course_cfg: dict, html: str, images_to_download: dict[str, Path]) -> list[dict]:
    course_id = course_cfg["courseId"]
    page_url = course_cfg["url"]
    module_groups = course_cfg["moduleGroups"]

    soup = BeautifulSoup(html, "lxml")
    content = (
        soup.select_one("article .entry-content .thecontent")
        or soup.select_one(".thecontent")
        or soup.select_one(".entry-content")
    )
    if not content:
        raise RuntimeError(f"Could not locate .thecontent on {page_url}")

    strip_noise(content)
    children = [c for c in content.children if isinstance(c, Tag)]

    grouped: list[tuple[int, str, Tag, list[Tag]]] = []
    current_group: tuple[int, str, Tag, list[Tag]] | None = None

    for el in children:
        if el.name in ("p", "h4", "h5"):
            text_only = clean_whitespace(el.get_text(" ", strip=True))
            m = QUESTION_START_RE.match(text_only)
            if m and (el.find(["strong", "b"]) or el.name in ("h4", "h5")):
                if current_group:
                    grouped.append(current_group)
                q_num = int(m.group(1))
                q_prompt = clean_whitespace(m.group(2))
                current_group = (q_num, q_prompt, el, [])
                continue

        if current_group is not None:
            current_group[3].append(el)

    if current_group:
        grouped.append(current_group)

    parsed_questions: list[dict] = []

    for q_num, raw_prompt, head_el, tail_els in grouped:
        # Strip inline trailing "Case 7 (NEW):" or "Case 2:" from prompt text
        initial_case_label: str | None = None
        m_inline_case = re.search(r"\b(Case\s+\d+(?:\s*\([^)]+\))?)\s*:?\s*$", raw_prompt, re.I)
        base_prompt = raw_prompt
        if m_inline_case:
            initial_case_label = m_inline_case.group(1).strip()
            base_prompt = raw_prompt[: m_inline_case.start()].strip()

        explanation_texts: list[str] = []
        explanation_blocks: list[dict] = []

        # Track per-variant blocks so Case 2 with its own topology or ACL CLI (like CCNA 3 Q56 & Q93) gets its exact blocks!
        current_case_label: str | None = initial_case_label
        pending_blocks: list[dict] = []
        all_head_and_body_images: list[dict] = []
        # Each entry: (case_label, blocks_for_this_variant, ul_tag)
        option_variants: list[tuple[str | None, list[dict], Tag]] = []

        def register_img(img_tag: Tag) -> dict | None:
            remote = extract_best_image_url(img_tag, page_url)
            if not remote:
                return None
            rel_path, disk_path = image_local_relpath(remote)
            images_to_download[remote] = disk_path
            alt_txt = (
                clean_whitespace(img_tag.get("alt") or "")
                or f"{course_cfg['shortCode']} Q{q_num} Topology Exhibit"
            )
            return {
                "type": "image",
                "src": rel_path,
                "alt": alt_txt,
                "originalUrl": remote,
            }

        for img in head_el.find_all("img"):
            b = register_img(img)
            if b:
                pending_blocks.append(b)
                all_head_and_body_images.append(b)

        for el in tail_els:
            cls = el.get("class") or []

            if el.name == "br":
                continue

            # Explanation box
            if el.name == "div" and "message_box" in cls:
                for sub in el.children:
                    if not isinstance(sub, Tag):
                        continue
                    if sub.name == "table":
                        tb = parse_table_element(sub)
                        if tb:
                            explanation_blocks.append(tb)
                    elif sub.name == "pre" or sub.find("pre"):
                        pre_tag = sub if sub.name == "pre" else sub.find("pre")
                        code_txt = pre_tag.get_text("\n", strip=True) if pre_tag else ""
                        if code_txt:
                            explanation_blocks.append({"type": "code", "code": code_txt})
                    else:
                        for img in sub.find_all("img"):
                            b = register_img(img)
                            if b:
                                explanation_blocks.append(b)
                        t = clean_whitespace(sub.get_text(" ", strip=True))
                        t = re.sub(r"^Explanation\s*:?\s*", "", t, flags=re.I).strip()
                        if t:
                            explanation_texts.append(t)
                if not explanation_texts and not explanation_blocks:
                    raw_exp = clean_whitespace(el.get_text(" ", strip=True))
                    raw_exp = re.sub(r"^Explanation\s*:?\s*", "", raw_exp, flags=re.I).strip()
                    if raw_exp:
                        explanation_texts.append(raw_exp)
                continue

            # Top-level <strong>Case 2:</strong> (found on CCNA 3 Q93!)
            if el.name in ("strong", "b"):
                s_txt = clean_whitespace(el.get_text(" ", strip=True))
                m_case = CASE_LABEL_RE.match(s_txt)
                if m_case:
                    current_case_label = m_case.group(1).strip()
                    pending_blocks = []
                continue

            # Option ULs (supports multiple Case 1..Case N variants!)
            if el.name in ("ul", "ol"):
                lis = el.find_all("li", recursive=False)
                if lis:
                    option_variants.append((current_case_label, list(pending_blocks), el))
                    current_case_label = None
                    pending_blocks = []
                    continue

            # Code wrapper (<pre> or <div class="cbc-code-wrapper"><pre>...)
            if el.name == "pre" or "cbc-code-wrapper" in cls or el.find("pre"):
                pre_node = el if el.name == "pre" else el.find("pre")
                if pre_node:
                    code_str = pre_node.get_text("\n", strip=True)
                    if code_str:
                        pending_blocks.append({"type": "code", "code": code_str})
                continue

            # Table outside message_box
            if el.name == "table":
                tb = parse_table_element(el)
                if tb:
                    explanation_blocks.append(tb)
                continue

            # Images inside <p> or <div class="wp-caption">
            imgs = el.find_all("img")
            if imgs:
                for img in imgs:
                    b = register_img(img)
                    if b:
                        pending_blocks.append(b)
                        all_head_and_body_images.append(b)
                continue

            # Paragraph text (could be "Case 2:" or follow-up question line)
            if el.name == "p":
                p_txt = clean_whitespace(el.get_text(" ", strip=True))
                if not p_txt:
                    continue
                m_case = CASE_LABEL_RE.match(p_txt)
                if m_case:
                    current_case_label = m_case.group(1).strip()
                    pending_blocks = []
                else:
                    pending_blocks.append({"type": "text", "text": p_txt})

        joined_exp = "\n\n".join(explanation_texts)
        m_mod = TOPIC_MODULE_RE.search(joined_exp)
        mod_num = int(m_mod.group(1)) if m_mod else 1
        grp = block_for_module(module_groups, mod_num)

        # Case A: Matching question (no <ul> options)
        if not option_variants:
            low_prompt = base_prompt.lower()
            matched_variants = None
            for key_sub, cfg_list in CURATED_MATCHING_OVERRIDES.items():
                if key_sub in low_prompt:
                    matched_variants = cfg_list
                    break
            if not matched_variants:
                raise RuntimeError(f"Unhandled non-UL question {course_id} Q{q_num}: {base_prompt}")

            non_img_prompt_blocks = [b for b in pending_blocks if b["type"] != "image"]
            final_exp_blocks = all_head_and_body_images + explanation_blocks

            for mv_idx, matched_cfg in enumerate(matched_variants):
                if len(matched_variants) > 1:
                    lbl = matched_cfg.get("label", f"Case {mv_idx + 1}")
                    q_id = f"{course_id}-q{q_num}-v{mv_idx + 1}"
                    disp_prompt = f"{base_prompt} [{lbl}]"
                else:
                    q_id = f"{course_id}-q{q_num}"
                    disp_prompt = base_prompt

                matching_pairs = [
                    {"id": f"{q_id}-pair-{i + 1}", "prompt": l_val, "target": r_val}
                    for i, (l_val, r_val) in enumerate(matched_cfg["pairs"])
                ]

                parsed_questions.append(
                    {
                        "id": q_id,
                        "courseId": course_id,
                        "examId": grp["id"],
                        "examTitle": grp["title"],
                        "shortExamTitle": f"Mod {mod_num} • {grp['shortTitle']}",
                        "modules": [mod_num],
                        "numberInExam": q_num,
                        "type": "matching",
                        "requiredSelections": len(matching_pairs),
                        "prompt": disp_prompt,
                        "blocks": non_img_prompt_blocks,
                        "options": [],
                        "matchingPairs": matching_pairs,
                        **(
                            {"matchingDistractors": matched_cfg["distractors"]}
                            if matched_cfg.get("distractors")
                            else {}
                        ),
                        **({"explanation": joined_exp} if joined_exp else {}),
                        **({"explanationBlocks": final_exp_blocks} if final_exp_blocks else {}),
                        "sourceUrl": page_url,
                    }
                )
            continue

        # Case B: Single-variant or Multi-Case MCQ
        total_variants = len(option_variants)
        shared_fallback_blocks = option_variants[0][1]

        for v_idx, (case_lbl, v_blocks, ul_el) in enumerate(option_variants):
            if total_variants > 1:
                effective_case = case_lbl or f"Case {v_idx + 1}"
                q_id = f"{course_id}-q{q_num}-v{v_idx + 1}"
                display_prompt = f"{base_prompt} [{effective_case}]"
                effective_blocks = v_blocks if v_blocks else shared_fallback_blocks
            else:
                q_id = f"{course_id}-q{q_num}"
                display_prompt = base_prompt
                effective_blocks = v_blocks

            lis = ul_el.find_all("li", recursive=False)
            opts: list[dict] = []
            for opt_i, li in enumerate(lis):
                opt_img_src = None
                li_img = li.find("img")
                if li_img:
                    b = register_img(li_img)
                    if b:
                        opt_img_src = b["src"]
                opt_text = clean_whitespace(li.get_text(" ", strip=True))
                opts.append(
                    {
                        "id": f"{q_id}-opt-{opt_i + 1}",
                        "text": opt_text,
                        **({"image": opt_img_src} if opt_img_src else {}),
                        "isCorrect": is_red_correct(li),
                    }
                )

            if len(opts) == 1:
                only_txt = opts[0]["text"].strip().lower()
                if only_txt == "permitted":
                    opts.append({"id": f"{q_id}-opt-2", "text": "denied", "isCorrect": False})
                elif only_txt == "denied":
                    opts.append({"id": f"{q_id}-opt-2", "text": "permitted", "isCorrect": False})

            correct_cnt = sum(1 for o in opts if o["isCorrect"])
            if correct_cnt == 0:
                raise RuntimeError(f"Zero correct options in {q_id}: {display_prompt}")
            req_sel = infer_required_selections(base_prompt, correct_cnt)
            q_type = "multiple" if req_sel > 1 else "single"

            parsed_questions.append(
                {
                    "id": q_id,
                    "courseId": course_id,
                    "examId": grp["id"],
                    "examTitle": grp["title"],
                    "shortExamTitle": f"Mod {mod_num} • {grp['shortTitle']}",
                    "modules": [mod_num],
                    "numberInExam": q_num,
                    "type": q_type,
                    "requiredSelections": req_sel,
                    "prompt": display_prompt,
                    "blocks": effective_blocks,
                    "options": opts,
                    **({"explanation": joined_exp} if joined_exp else {}),
                    **({"explanationBlocks": explanation_blocks} if explanation_blocks else {}),
                    "sourceUrl": page_url,
                }
            )

    return parsed_questions


def download_single_image(item: tuple[str, Path]) -> tuple[str, bool]:
    url, dest = item
    if dest.exists() and dest.stat().st_size > 200:
        return url, True
    for _ in range(3):
        try:
            r = requests.get(url, headers=HEADERS, timeout=25)
            if r.status_code == 200 and len(r.content) > 100:
                dest.write_bytes(r.content)
                return url, True
        except Exception:
            pass
    return url, False


def main() -> None:
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    images_to_download: dict[str, Path] = {}
    course_payloads: list[tuple[dict, list[dict]]] = []

    for course_cfg in COURSES:
        print(f"\nFetching {course_cfg['code']}: {course_cfg['url']}")
        resp = requests.get(course_cfg["url"], headers=HEADERS, timeout=30)
        resp.raise_for_status()
        qs = parse_course_final(course_cfg, resp.text, images_to_download)
        print(f"  Parsed {len(qs)} official questions for {course_cfg['shortCode']}.")
        course_payloads.append((course_cfg, qs))

    print(f"\nDownloading {len(images_to_download)} unique high-resolution exhibits across CCNA 2 + CCNA 3...")
    ok_imgs = 0
    failed_imgs: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for url, ok in pool.map(download_single_image, list(images_to_download.items())):
            if ok:
                ok_imgs += 1
            else:
                failed_imgs.append(url)

    if failed_imgs:
        raise RuntimeError(f"Failed to download images: {failed_imgs}")

    referenced_files = {p.name for p in images_to_download.values()}
    for existing in IMAGES_DIR.iterdir():
        if existing.is_file() and existing.name not in referenced_files:
            existing.unlink()

    for course_cfg, questions in course_payloads:
        exams_meta = []
        print(f"\n--- {course_cfg['code']} Breakdown ---")
        course_imgs = set()
        for q in questions:
            for b in q["blocks"] + q.get("explanationBlocks", []):
                if b["type"] == "image":
                    course_imgs.add(b["src"])
            for o in q["options"]:
                if o.get("image"):
                    course_imgs.add(o["image"])

        for grp in course_cfg["moduleGroups"]:
            grp_qs = [q for q in questions if q["examId"] == grp["id"]]
            img_cnt = sum(
                len([b for b in q["blocks"] if b["type"] == "image"])
                + len([b for b in q.get("explanationBlocks", []) if b["type"] == "image"])
                + len([o for o in q["options"] if o.get("image")])
                for q in grp_qs
            )
            exams_meta.append(
                {
                    "id": grp["id"],
                    "title": grp["title"],
                    "shortTitle": grp["shortTitle"],
                    "category": grp["category"],
                    "modules": grp["modules"],
                    "url": course_cfg["url"],
                    "questionCount": len(grp_qs),
                    "imageCount": img_cnt,
                }
            )
            print(f"  {grp['shortTitle']:42s}: {len(grp_qs):3d} Qs, {img_cnt:2d} exhibits")

        payload = {
            "generatedAt": "2026-12-08T15:00:00Z",
            "courseId": course_cfg["courseId"],
            "code": course_cfg["code"],
            "shortCode": course_cfg["shortCode"],
            "kicker": course_cfg["kicker"],
            "heading": course_cfg["heading"],
            "courseTitle": course_cfg["courseTitle"],
            "moduleNames": course_cfg["moduleNames"],
            "totalQuestions": len(questions),
            "totalImages": len(course_imgs),
            "exams": exams_meta,
            "questions": questions,
        }

        out_file = DATA_DIR / course_cfg["outFile"]
        out_file.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"  Saved {out_file} ({len(questions)} Qs, {len(course_imgs)} unique exhibits)")

    # Remove old single-course question-bank.json if present to keep dist clean
    legacy_json = DATA_DIR / "question-bank.json"
    if legacy_json.exists():
        legacy_json.unlink()

    print(f"\nALL DONE: {ok_imgs}/{len(images_to_download)} high-res images verified locally.")


if __name__ == "__main__":
    main()
