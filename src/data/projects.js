// Approved public projects. Six public products. Retired project records are archived in archive/data/.
export const PROJECTS = [
  {
    "id": "acquisition",
    "num": "01",
    "title": "Customer Acquisition",
    "project": "Revenue Systems",
    "category": "Revenue & Growth",
    "description": "A repeatable customer acquisition flow: find the right buyers, build each one a personalized demo, and follow up until they reply or book.",
    "capabilities": [
      "Sales Strategy",
      "AI Automation",
      "Revenue Growth"
    ],
    "cover": "assets/cards/crm2.webp",
    "coverAlt": "Customer relationship management graphic on a laptop with floating sales, contact and analytics icons.",
    "overview": {
      "whatItIs": [
        "Customer Acquisition is a repeatable flow: find the right buyers, build each one a personalized demo, and follow up until they reply or book.",
        "This version was tailored to contractors: the demo and follow-up reflect a contractor-facing service, while the underlying phases can be adapted to other offers.",
        "The system connects targeting, qualification, personalized demonstrations, outreach and follow-up with CRM visibility."
      ],
      "challenges": [
        "Sales teams waste time researching prospects that do not fit the target profile.",
        "Generic outreach makes it hard for a prospect to see how the offer applies to their business.",
        "Manual prospecting and enrichment limit sales capacity.",
        "Follow-ups are inconsistent when replies, demo activity and bookings live in different places.",
        "Fragmented customer information reduces pipeline visibility.",
        "A one-off campaign is hard to repeat without a defined flow."
      ],
      "value": [
        "Better allocation of sales effort toward prospects that fit.",
        "More relevant engagement because the demo reflects the prospect’s business.",
        "Less repetitive research and enrichment work.",
        "Follow-up that responds to actual engagement rather than a fixed cadence.",
        "A clearer record of replies, bookings and pipeline status.",
        "A reusable acquisition flow that can be adapted to other offers."
      ],
      "contribution": {
        "lead": "I worked across the targeting logic and the demo/follow-up layer: defining who to pursue, connecting demo engagement to the next sales action, and building parts of the follow-up engine.",
        "blocks": [
          {
            "label": "Problem",
            "text": "Generic outreach made it difficult for a prospect to see how the offer applied to their business, while the team needed replies and bookings to drive the next step."
          },
          {
            "label": "What I did",
            "text": "Defined the target segments, qualification criteria and follow-up rules used to prioritize prospects. Built parts of the demo follow-up engine, including inbox sync and booking detection, and set up the contractor demo interface."
          },
          {
            "label": "Scope",
            "text": "I worked across strategy and implementation within a wider acquisition workflow that also included lead sourcing, enrichment and outreach. This version was tailored to contractors; the flow itself is reusable."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "Customer Acquisition / Business process",
      "title": "How Customer Acquisition works",
      "intro": "A repeatable acquisition flow built around a personalized demo. This version is tailored to contractors; the same phases can be adapted to other offers. After the demo, the process moves into outreach and follow-up; replies and bookings can happen during initial outreach or later follow-up.",
      "nodes": [
        {
          "id": "target",
          "num": "01",
          "title": "Define the target",
          "visible": "Identify the ideal customer.",
          "icon": "target",
          "x": 60,
          "y": 180,
          "explanation": "Define the ideal customer based on industry, location, company characteristics and business needs. This establishes where the team should focus. This version was tailored to contractors, but the targeting step can be adapted to another offer."
        },
        {
          "id": "find",
          "num": "02",
          "title": "Find & qualify",
          "visible": "Source, enrich and prioritize prospects.",
          "icon": "search",
          "x": 330,
          "y": 180,
          "explanation": "Identify businesses that match the target profile, enrich existing records with decision-makers and relevant details, and prioritize the strongest opportunities using fit and signals such as hiring activity."
        },
        {
          "id": "demo",
          "num": "03",
          "title": "Personalize the demo",
          "visible": "Show the offer in their own context.",
          "icon": "spark",
          "x": 600,
          "y": 180,
          "explanation": "Generate a personalized demonstration website or AI experience based on the prospect’s business. The contractor demo interface showed how the service would work in their environment."
        },
        {
          "id": "outreach",
          "num": "04",
          "title": "Outreach & engagement",
          "visible": "Start a relevant sales conversation.",
          "icon": "message",
          "x": 870,
          "y": 180,
          "explanation": "After the demo, use business context to prepare personalized outreach. Track replies, demo activity and booking signals so the next action is based on what the prospect actually does."
        },
        {
          "id": "nurture",
          "num": "05",
          "title": "Follow up if no reply",
          "visible": "Continue only when it makes sense.",
          "icon": "repeat",
          "x": 1140,
          "y": 180,
          "explanation": "Continue appropriate follow-up when there is no response. Avoid sending the same message again; use engagement and context to decide whether and when to follow up."
        },
        {
          "id": "crm",
          "num": "06",
          "title": "Convert & improve",
          "visible": "Turn replies and bookings into pipeline.",
          "icon": "pipeline",
          "x": 1410,
          "y": 180,
          "explanation": "Route replies and booked conversations to the sales team, record the next action and keep pipeline visibility. The outcome informs which targets and messages are worth repeating."
        }
      ],
      "connections": [
        {
          "from": "target",
          "to": "find",
          "kind": "main"
        },
        {
          "from": "find",
          "to": "demo",
          "kind": "main"
        },
        {
          "from": "demo",
          "to": "outreach",
          "kind": "main"
        },
        {
          "from": "outreach",
          "to": "nurture",
          "kind": "conditional",
          "label": "If no reply"
        },
        {
          "from": "nurture",
          "to": "crm",
          "kind": "main"
        },
        {
          "from": "outreach",
          "to": "crm",
          "kind": "shortcut",
          "label": "Reply or booking"
        }
      ],
      "canvas": {
        "width": 1680,
        "height": 520
      },
      "labels": [
        {
          "text": "If no reply",
          "x": 990,
          "y": 340,
          "kind": "conditional"
        },
        {
          "text": "Reply or booking",
          "x": 1160,
          "y": 110,
          "kind": "shortcut"
        }
      ],
      "spine": {
        "from": "target",
        "to": "crm",
        "label": "CRM context supports the full process",
        "labelX": 600,
        "labelY": 430
      },
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "Customer Acquisition horizontal process flow",
      "scopeNote": "Business process view · A reusable acquisition flow tailored here to contractors. Underlying components may operate as separate workflows.",
      "start": "target"
    }
  },
  {
    "id": "h2ops",
    "num": "02",
    "title": "H2Ops Dispatch",
    "fullTitle": "H2Ops Dispatch — Service Dispatch & Contractor Operations",
    "project": "H2Ops",
    "category": "Business & Operations",
    "description": "Takes a service request, matches it to a contractor who commits to the job, and confirms the booking after the customer accepts the quote.",
    "capabilities": [
      "Supply & Demand Coordination",
      "Operations Automation",
      "Service Management"
    ],
    "cover": "assets/cards/dispatch.jpeg",
    "coverAlt": "Abstract Ottawa service coverage map connecting a central dispatch hub with local neighbourhoods.",
    "overview": {
      "whatItIs": [
        "H2Ops Dispatch takes a service request, matches it to a contractor who commits to the job, and confirms the booking after the customer accepts the quote.",
        "The process runs from customer intake and coverage checks through contractor commitment, quoting and customer approval. Contractor acquisition and onboarding feed the available supply.",
        "It is designed to reduce manual coordination and give operations a clearer view of demand, committed supply, quotes and outstanding decisions."
      ],
      "challenges": [
        "Requests get delayed when coverage, contractor commitment and pricing are handled across separate conversations.",
        "Contractors need the basic request details before they can decide whether to accept a job.",
        "Quotes and customer approvals are hard to track when they live in messages.",
        "Operations lacks a single view of demand, committed supply and outstanding decisions.",
        "Requests can stall when a contractor declines or a customer rejects the quote.",
        "Scaling the business adds coordination work faster than the team can absorb it."
      ],
      "value": [
        "A structured request the operations team can act on.",
        "A clear path from match to contractor commitment and customer approval.",
        "Less manual coordination across customer, contractor and operations.",
        "A visible record of quotes, confirmations and exceptions.",
        "More consistent customer and contractor experiences.",
        "A more scalable service delivery model."
      ],
      "contribution": {
        "lead": "I worked on the front door of Dispatch: how a request enters the system, what the customer is asked, how the request is validated, and how the customer receives a reference. The wider system covered supply readiness, matching, contractor commitment, quoting and customer confirmation.",
        "blocks": [
          {
            "label": "Problem",
            "text": "A request creates an expectation, but dispatch can only fulfil it when coverage, contractor commitment, pricing and customer approval line up."
          },
          {
            "label": "What I did",
            "text": "Built and refined the public intake flow: which request details dispatch receives, how the request is validated, and how the customer receives a confirmation reference."
          },
          {
            "label": "Scope",
            "text": "I worked on the intake-to-queue handoff; coverage, contractor commitment, quoting and customer confirmation sat within the wider Dispatch system."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "H2Ops Dispatch / Business process",
      "title": "How H2Ops Dispatch works",
      "intro": "A customer request moves through matching, contractor commitment and a customer-approved quote before Operations records the booking. Contractor supply feeds the match.",
      "nodes": [
        {
          "id": "customer",
          "num": "01",
          "title": "Customer request",
          "visible": "Submit the service need.",
          "icon": "message",
          "x": 60,
          "y": 180,
          "explanation": "Customers submit a service request describing the work, location and preferences. This creates a structured starting point for the business instead of scattered messages or phone calls."
        },
        {
          "id": "match",
          "num": "02",
          "title": "Match supply",
          "visible": "Find a contractor ready to receive work.",
          "icon": "link",
          "x": 330,
          "y": 180,
          "explanation": "H2Ops validates the request, checks service coverage and identifies a contractor who is ready to receive the work. The contractor receives the basic request details needed to decide whether to accept the job."
        },
        {
          "id": "accept",
          "num": "03",
          "title": "Contractor accepts job",
          "visible": "Review the basics and commit.",
          "icon": "check",
          "x": 600,
          "y": 180,
          "explanation": "The contractor reviews the basics and accepts the job. This is a commitment to do the work before the commercial details are finalized."
        },
        {
          "id": "quote",
          "num": "04",
          "title": "Quote & availability",
          "visible": "Send pricing, scope and timing.",
          "icon": "clipboard",
          "x": 870,
          "y": 180,
          "explanation": "The contractor shares the quote, pricing, scope and availability with the customer. The quote turns the committed job into a clear commercial offer."
        },
        {
          "id": "customerAccept",
          "num": "05",
          "title": "Customer accepts quote",
          "visible": "Approve the quote and confirm.",
          "icon": "calendar",
          "x": 1140,
          "y": 180,
          "explanation": "The customer reviews the quote and accepts. The booking is confirmed once the customer accepts."
        },
        {
          "id": "operations",
          "num": "06",
          "title": "Operations",
          "visible": "Record the booking and manage exceptions.",
          "icon": "pipeline",
          "x": 1410,
          "y": 180,
          "explanation": "Record the confirmed booking, track exceptions and keep visibility across requests, contractors and outstanding decisions. Requests without a match, contractor acceptance or quote approval return to Operations for review."
        },
        {
          "id": "acquire",
          "num": "S1",
          "title": "Contractor acquisition",
          "visible": "Find service providers.",
          "icon": "contact",
          "x": 60,
          "y": 430,
          "explanation": "Identify and recruit contractors based on the services and geographic areas the business wants to cover."
        },
        {
          "id": "onboard",
          "num": "S2",
          "title": "Onboarding",
          "visible": "Capture services, coverage and availability.",
          "icon": "id",
          "x": 330,
          "y": 430,
          "explanation": "Collect the contractor’s services, coverage, availability and operating preferences."
        },
        {
          "id": "ready",
          "num": "S3",
          "title": "Ready to receive work",
          "visible": "Confirm usable service capacity.",
          "icon": "check",
          "x": 600,
          "y": 430,
          "explanation": "Distinguish contractors who are ready to receive work from those who are still potential partners. This is usable service capacity, not the size of the contractor database."
        }
      ],
      "connections": [
        {
          "from": "customer",
          "to": "match",
          "kind": "demand"
        },
        {
          "from": "match",
          "to": "accept",
          "kind": "main"
        },
        {
          "from": "accept",
          "to": "quote",
          "kind": "main"
        },
        {
          "from": "quote",
          "to": "customerAccept",
          "kind": "main"
        },
        {
          "from": "customerAccept",
          "to": "operations",
          "kind": "main"
        },
        {
          "from": "acquire",
          "to": "onboard",
          "kind": "supply"
        },
        {
          "from": "onboard",
          "to": "ready",
          "kind": "supply"
        },
        {
          "from": "ready",
          "to": "match",
          "kind": "supply"
        }
      ],
      "canvas": {
        "width": 1680,
        "height": 720
      },
      "labels": [
        {
          "text": "Customer demand",
          "x": 165,
          "y": 86,
          "kind": "demand"
        },
        {
          "text": "Contractor supply",
          "x": 165,
          "y": 376,
          "kind": "supply"
        }
      ],
      "spine": {
        "from": "customer",
        "to": "operations",
        "label": "Operations supports the full process",
        "labelX": 600,
        "labelY": 690
      },
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "H2Ops Dispatch horizontal process flow",
      "scopeNote": "Business process view · Not a verified live integration.",
      "start": "customer"
    }
  },
  {
    "id": "communications",
    "num": "03",
    "title": "AI Customer Communications",
    "project": "Customer Operations",
    "category": "AI Solutions",
    "description": "Answers calls and texts, qualifies the request, books or changes appointments, and hands security-sensitive or ambiguous conversations to a person.",
    "capabilities": [
      "Conversational AI",
      "Customer Experience",
      "Communication Automation"
    ],
    "cover": "assets/cards/call.webp",
    "coverAlt": "AI customer-call illustration with a humanoid robot interacting with digital screens.",
    "overview": {
      "whatItIs": [
        "AI Customer Communications answers calls and texts, qualifies the request, books or changes appointments, and hands security-sensitive or ambiguous conversations to a person.",
        "The system combines inquiry management, voice and SMS agents, appointment actions, customer reactivation and a designed human-handoff path.",
        "The human-handoff path is the boundary of the automated workflow: routine requests complete automatically, while anything that needs identity checks, security judgment or a person leaves the automation with context intact."
      ],
      "challenges": [
        "Missed calls and unanswered customer inquiries.",
        "Slow responses that lose the opportunity.",
        "Repetitive conversations consuming staff time.",
        "Limited customer service availability outside business hours.",
        "Appointment changes handled manually across channels.",
        "Underused customer databases.",
        "Context lost when a conversation moves from a call to a text.",
        "Automated workflows need a safe exit when identity, security or judgment is involved."
      ],
      "value": [
        "Faster, more consistent customer responses.",
        "Voice and SMS coverage without proportional staffing increases.",
        "Less manual appointment work.",
        "More useful conversations with existing customers.",
        "A clear human-handoff path for security-sensitive or ambiguous requests.",
        "A visible record of conversations, decisions and handoffs.",
        "A more scalable communication model."
      ],
      "contribution": {
        "lead": "I led the project end-to-end: defining inquiry triage and appointment rules, building and testing the voice and SMS workflows, and adding a human-handoff path for security-sensitive or ambiguous requests before release.",
        "blocks": [
          {
            "label": "Problem",
            "text": "Slow or inconsistent responses were losing inquiries, while booking commitments needed to respect service duration and calendar availability. A conversation could move from a call to a text, and some requests needed a person rather than automation."
          },
          {
            "label": "What I did",
            "text": "Defined inquiry triage and appointment rules: how inquiries were captured, prioritized and routed, and when a voice or SMS response could offer or change a time. Built and tested the voice and SMS workflows, including booking, rescheduling and cancellation, and added a human-handoff path for requests that needed identity checks, security judgment or a person. Prepared the system for release."
          },
          {
            "label": "Scope",
            "text": "Voice, SMS, reactivation and human handoff were separate workflows within one communication project; I owned the project from idea through release preparation."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "AI Customer Communications / Business process",
      "title": "How AI Customer Communications works",
      "intro": "Incoming inquiries and customer reactivation converge into a shared understanding step, then move into voice or SMS conversations. Routine requests complete through the next action; security-sensitive or ambiguous conversations move to a person.",
      "nodes": [
        {
          "id": "inquiries",
          "num": "01",
          "title": "Incoming inquiries",
          "visible": "Capture new customer interest.",
          "icon": "message",
          "x": 60,
          "y": 80,
          "explanation": "Collect incoming calls, texts and messages, including the source and contact details. Create a structured starting point instead of scattered conversations across channels."
        },
        {
          "id": "reactivation",
          "num": "02",
          "title": "Customer reactivation",
          "visible": "Reconnect with existing prospects.",
          "icon": "repeat",
          "x": 60,
          "y": 400,
          "explanation": "Identify previous customers and inactive prospects who may still benefit from the service. Start relevant conversations without relying only on new customer acquisition."
        },
        {
          "id": "understand",
          "num": "03",
          "title": "Understand the request",
          "visible": "Qualify intent, urgency and context.",
          "icon": "search",
          "x": 330,
          "y": 240,
          "explanation": "Evaluate the nature, urgency and relevance of each inquiry. Decide whether the request is routine, needs an appointment action, or should go to a person."
        },
        {
          "id": "voice",
          "num": "04",
          "title": "AI voice agent",
          "visible": "Handle routine phone conversations.",
          "icon": "phone",
          "tone": "channel",
          "x": 600,
          "y": 120,
          "explanation": "Handle routine phone conversations: understand the request, answer common questions and support appointment-related actions. Keep the conversation within the automated workflow’s boundaries."
        },
        {
          "id": "sms",
          "num": "05",
          "title": "AI SMS agent",
          "visible": "Continue the conversation by text.",
          "icon": "message",
          "tone": "channel",
          "x": 600,
          "y": 380,
          "explanation": "Interpret customer messages, respond and continue the conversation asynchronously. Apply the same triage and appointment rules as the voice workflow."
        },
        {
          "id": "next",
          "num": "06",
          "title": "Next action & appointments",
          "visible": "Answer, book, change or hand off.",
          "icon": "calendar",
          "x": 870,
          "y": 240,
          "explanation": "Decide the next action: answer, book, reschedule, cancel, continue the conversation or hand off. Appointment actions respect service duration and calendar availability."
        },
        {
          "id": "handoff",
          "num": "07",
          "title": "Human handoff",
          "visible": "Route sensitive or ambiguous requests to a person.",
          "icon": "contact",
          "tone": "exception",
          "x": 1140,
          "y": 400,
          "explanation": "Route security-sensitive, identity-related or ambiguous conversations to a person with the context already collected. The automated workflow stops rather than guessing."
        },
        {
          "id": "crm",
          "num": "08",
          "title": "CRM & follow-up",
          "visible": "Record the outcome and next action.",
          "icon": "pipeline",
          "x": 1410,
          "y": 240,
          "explanation": "Record the conversation, outcome, next action and handoff state. Keep follow-up and communication history visible to the team."
        }
      ],
      "connections": [
        {
          "from": "inquiries",
          "to": "understand",
          "kind": "entry"
        },
        {
          "from": "reactivation",
          "to": "understand",
          "kind": "entry"
        },
        {
          "from": "understand",
          "to": "voice",
          "kind": "channel"
        },
        {
          "from": "understand",
          "to": "sms",
          "kind": "channel"
        },
        {
          "from": "voice",
          "to": "next",
          "kind": "channel"
        },
        {
          "from": "sms",
          "to": "next",
          "kind": "channel"
        },
        {
          "from": "next",
          "to": "handoff",
          "kind": "exception",
          "label": "Security or judgment"
        },
        {
          "from": "next",
          "to": "crm",
          "kind": "shortcut",
          "label": "Resolved"
        },
        {
          "from": "handoff",
          "to": "crm",
          "kind": "main"
        }
      ],
      "canvas": {
        "width": 1680,
        "height": 720
      },
      "labels": [
        {
          "text": "Entry point A",
          "x": 165,
          "y": 66,
          "kind": "entry"
        },
        {
          "text": "Entry point B",
          "x": 165,
          "y": 386,
          "kind": "entry"
        },
        {
          "text": "Parallel conversational channels",
          "x": 705,
          "y": 104,
          "kind": "channel"
        }
      ],
      "spine": {
        "from": "inquiries",
        "to": "crm",
        "label": "CRM supports the full communication lifecycle",
        "labelX": 840,
        "labelY": 615
      },
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "AI Customer Communications horizontal process flow",
      "scopeNote": "Business process view · Voice, SMS, reactivation and human handoff are complementary workflows within one project, not a verified single live integration.",
      "start": "inquiries"
    }
  },
  {
    "id": "knowledge",
    "num": "04",
    "title": "B.R.A.I.N.",
    "subtitle": "Because Remembering Anything Is Nightmarish",
    "project": "Knowledge Systems",
    "category": "AI Solutions",
    "description": "A company knowledge assistant that answers employee questions from internal documents, SOPs and playbooks.",
    "capabilities": [
      "Knowledge Management",
      "Retrieval-Augmented Generation (RAG)",
      "Enterprise AI Adoption"
    ],
    "cover": "assets/cards/connection.png",
    "coverAlt": "Obsidian-style knowledge graph showing linked notes, tags and source topics on a dark canvas.",
    "overview": {
      "whatItIs": [
        "B.R.A.I.N. (Because Remembering Anything Is Nightmarish) is a company knowledge assistant that answers employee questions from internal documents, SOPs and playbooks, within the access boundaries that apply to them.",
        "It combines an operating library of procedures, policies, playbooks and organizational memory with an assistant that retrieves the relevant material and answers in company-specific terms.",
        "The access boundary is part of the design: the assistant answers from the documents the employee is allowed to use, not from a generic model’s memory."
      ],
      "challenges": [
        "Business knowledge is scattered across multiple documents and platforms.",
        "Employees spend too much time searching for information.",
        "Repeated questions consume management time.",
        "Procedures are applied inconsistently.",
        "Institutional knowledge leaves when employees leave.",
        "Employee onboarding takes too long.",
        "Generic AI assistants lack company-specific context.",
        "Centralizing knowledge can blur who is allowed to see what."
      ],
      "value": [
        "Centralized organizational intelligence.",
        "Faster access to relevant business information.",
        "More consistent execution of company procedures.",
        "Less dependence on individual employees’ knowledge.",
        "More efficient employee training and onboarding.",
        "Company-specific AI assistance.",
        "Better preservation of institutional knowledge.",
        "Answers that respect document-access boundaries."
      ],
      "contribution": {
        "lead": "I defined the operating-library structure and document-access boundaries, then built the assistant’s onboarding, chat and organization-scoped retrieval, along with playbooks and organizational memory.",
        "blocks": [
          {
            "label": "Problem",
            "text": "Knowledge was scattered across documents and platforms, slowing onboarding and making routine answers depend on whoever was available. A generic assistant could not respect company-specific access boundaries."
          },
          {
            "label": "What I did",
            "text": "Defined the operating-library structure and document-access boundaries for procedures, decisions and playbooks. Implemented the assistant’s onboarding and chat experience, including the organization-scoped path that retrieved available documents and memory, and added playbook and organizational-memory features."
          },
          {
            "label": "Scope",
            "text": "The operating library and retrieval prototype remained separate systems; I worked across their knowledge structure and the assistant experience."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "B.R.A.I.N. / Business process",
      "title": "How B.R.A.I.N. works",
      "intro": "Knowledge is captured and organized in an operating library, then retrieved when an employee asks a question. The assistant answers from company sources within the applicable access boundaries, and the answer supports a decision or action.",
      "nodes": [
        {
          "id": "capture",
          "num": "01",
          "title": "Capture knowledge",
          "visible": "Collect how the business operates.",
          "icon": "book",
          "x": 60,
          "y": 180,
          "explanation": "Collect standard operating procedures, company policies, sales playbooks, important decisions and operational lessons. Turn scattered documents and institutional memory into a structured source."
        },
        {
          "id": "organize",
          "num": "02",
          "title": "Organize & maintain",
          "visible": "Create a usable library.",
          "icon": "layers",
          "x": 330,
          "y": 180,
          "explanation": "Organize knowledge by category, department, procedure and playbook. Keep it current as the business changes, and distinguish active practices from outdated information."
        },
        {
          "id": "ask",
          "num": "03",
          "title": "Ask a question",
          "visible": "Use natural language.",
          "icon": "search",
          "x": 600,
          "y": 180,
          "explanation": "An employee asks a question about a procedure, responsibility, sales practice or operational requirement. They do not need to know which document contains the answer."
        },
        {
          "id": "retrieve",
          "num": "04",
          "title": "Retrieve & answer",
          "visible": "Ground the answer in company sources.",
          "icon": "spark",
          "x": 870,
          "y": 180,
          "explanation": "Find the relevant passages in the available company sources and generate an answer grounded in them. Apply the organization and document-access boundaries that apply to the employee."
        },
        {
          "id": "act",
          "num": "05",
          "title": "Act with context",
          "visible": "Turn knowledge into a decision or action.",
          "icon": "check",
          "x": 1140,
          "y": 180,
          "explanation": "Use the answer to follow a procedure, make a decision or complete a task with more independence. The goal is consistency without making every routine question depend on management."
        }
      ],
      "connections": [
        {
          "from": "capture",
          "to": "organize",
          "kind": "main"
        },
        {
          "from": "organize",
          "to": "ask",
          "kind": "main"
        },
        {
          "from": "ask",
          "to": "retrieve",
          "kind": "main"
        },
        {
          "from": "retrieve",
          "to": "act",
          "kind": "main"
        }
      ],
      "canvas": {
        "width": 1400,
        "height": 520
      },
      "labels": [
        {
          "text": "Knowledge library",
          "x": 165,
          "y": 86,
          "kind": "knowledge"
        },
        {
          "text": "Assistant experience",
          "x": 810,
          "y": 86,
          "kind": "assistance"
        }
      ],
      "spine": {
        "from": "capture",
        "to": "act",
        "label": "Access boundaries apply to every answer",
        "labelX": 600,
        "labelY": 430
      },
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "B.R.A.I.N. horizontal knowledge flow",
      "scopeNote": "Business process view · The knowledge library and assistant are complementary; no automatic synchronization is verified.",
      "start": "capture"
    }
  },
  {
    "id": "safiy",
    "num": "05",
    "title": "Safiy-Agent",
    "project": "Contextual AI",
    "category": "Product & Innovation",
    "description": "A Mac-based meeting assistant that records, transcribes and organizes conversations locally, then helps with follow-up.",
    "capabilities": [
      "Contextual AI",
      "Workplace Productivity",
      "Product Innovation"
    ],
    "cover": "assets/cards/safiy.webp",
    "coverAlt": "Representative artwork for Safiy-Agent, a local-first contextual AI workplace assistant.",
    "overview": {
      "whatItIs": [
        "Safiy-Agent is a Mac-based meeting assistant that records, transcribes and organizes conversations locally, then helps with follow-up.",
        "It combines meeting capture, Knowledge Banks and workspaces, contextual retrieval, real-time assistance and optional connected actions.",
        "Recording and transcription happen on the Mac by default; connected services are explicit choices."
      ],
      "challenges": [
        "Valuable information is lost after meetings.",
        "Note-taking and summaries take too much time.",
        "Retrieving information from previous conversations is difficult.",
        "People switch between too many business applications.",
        "Post-meeting administrative tasks are handled manually.",
        "Generic AI assistants lack relevant workplace context.",
        "Uploading recordings creates privacy and adoption barriers."
      ],
      "value": [
        "Improved meeting productivity.",
        "Better retention and accessibility of business knowledge.",
        "Reduced post-meeting administrative workload.",
        "More informed professional conversations.",
        "Greater continuity between discussions and business actions.",
        "Less application switching.",
        "Greater control over sensitive information."
      ],
      "contribution": {
        "lead": "I built Safiy-Agent as a local-first meeting assistant: meeting capture, Knowledge Banks and workspaces, retrieval, contextual assistance and optional connected actions.",
        "blocks": [
          {
            "label": "Problem",
            "text": "Meeting context is easy to lose, but uploading recordings can create privacy and adoption barriers."
          },
          {
            "label": "What I did",
            "text": "Added Knowledge Bank imports, improved retrieval indexing and prepared beta releases."
          },
          {
            "label": "Scope",
            "text": "I worked within a local-first direction — recording and transcription on the Mac by default, with connected services treated as explicit choices. The broader assistant, connected actions and suggested tasks extend beyond the features I built."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "Safiy-Agent / Product flow",
      "title": "How Safiy-Agent works",
      "intro": "A meeting is captured and transcribed locally, connected to the knowledge the user chooses, then used to provide context and support follow-up. Preserved knowledge feeds future work.",
      "nodes": [
        {
          "id": "capture",
          "num": "01",
          "title": "Capture conversations",
          "visible": "Record and transcribe meetings on the Mac.",
          "icon": "mic",
          "x": 60,
          "y": 180,
          "explanation": "Record and transcribe professional conversations across virtual and in-person meetings. Recording and transcription happen on the Mac by default, turning spoken information into searchable content."
        },
        {
          "id": "knowledge",
          "num": "02",
          "title": "Connect knowledge",
          "visible": "Bring relevant information together.",
          "icon": "layers",
          "x": 330,
          "y": 180,
          "explanation": "Organize documents, reference material, previous conversations and project-specific information through Knowledge Banks and Workspaces. Give the assistant relevant professional context rather than relying only on general knowledge."
        },
        {
          "id": "context",
          "num": "03",
          "title": "Retrieve context",
          "visible": "Find the information that matters now.",
          "icon": "search",
          "x": 600,
          "y": 180,
          "explanation": "Use the current conversation, meeting history and connected knowledge to retrieve the most relevant context. The goal is to avoid making the user repeat information the system already has."
        },
        {
          "id": "assistant",
          "num": "04",
          "title": "Contextual assistance",
          "visible": "Support the conversation in the moment.",
          "icon": "spark",
          "x": 870,
          "y": 180,
          "explanation": "Combine professional context with AI assistance to answer questions, prepare for conversations and support real-time work. The assistant is meant to fit the workflow rather than become another tool to manage."
        },
        {
          "id": "continuous",
          "num": "05",
          "title": "Act & carry forward",
          "visible": "Turn context into follow-up and future knowledge.",
          "icon": "repeat",
          "x": 1140,
          "y": 180,
          "explanation": "Support optional connected actions such as email drafts, calendar updates and documents, subject to permissions. Preserve transcripts and useful knowledge so context carries into future conversations and work."
        }
      ],
      "connections": [
        {
          "from": "capture",
          "to": "knowledge",
          "kind": "main"
        },
        {
          "from": "knowledge",
          "to": "context",
          "kind": "main"
        },
        {
          "from": "context",
          "to": "assistant",
          "kind": "main"
        },
        {
          "from": "assistant",
          "to": "continuous",
          "kind": "main"
        }
      ],
      "canvas": {
        "width": 1400,
        "height": 520
      },
      "labels": [
        {
          "text": "Local-first capture",
          "x": 165,
          "y": 86,
          "kind": "context"
        },
        {
          "text": "Optional connected services",
          "x": 900,
          "y": 86,
          "kind": "assist"
        }
      ],
      "spine": {
        "from": "capture",
        "to": "continuous",
        "label": "Knowledge carries into future work",
        "labelX": 600,
        "labelY": 430
      },
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "Safiy-Agent horizontal product flow",
      "scopeNote": "Product concept · Local-first; optional connected services may use external processing.",
      "start": "capture"
    }
  },
  {
    "id": "nupa",
    "num": "06",
    "title": "Nupa",
    "project": "Portfolio Assistant",
    "category": "Website & AI",
    "description": "Nour’s Unique Portfolio Assistant: an optional AI guide for questions, guided presentations and contact.",
    "capabilities": [
      "Product Design",
      "Conversational AI",
      "Full-Stack Systems"
    ],
    "cover": "assets/cards/nupa-assistant.svg",
    "coverAlt": "Abstract Nupa assistant interface with an assistant orb and portfolio, guide and contact details.",
    "overview": {
      "whatItIs": [
        "Nupa — Nour’s Unique Portfolio Assistant — is the optional AI guide inside Nour’s portfolio. It answers questions, presents the work and helps visitors move from interest to contact.",
        "The portfolio remains a static, data-driven experience built with native ES modules and works fully without Nupa. Nupa runs as a separate Cloudflare Worker with D1 storage, Gemini text and Live voice, and independently gated Google Workspace and Resend integrations.",
        "Nupa is deployed publicly. Voice, email, booking and connected actions remain gated by runtime configuration and authorization."
      ],
      "challenges": [
        "A portfolio has to work for recruiters, clients and visitors who just want to explore.",
        "A guided tour can help, but it must never become required or trap the visitor.",
        "AI answers need verified portfolio context, not generic model guesses.",
        "Voice and text need one coherent conversation across devices and sessions.",
        "Contact and booking need explicit first-party confirmation before any external action.",
        "AI usage needs cost, rate and concurrency boundaries.",
        "The portfolio must stay fast and accessible when Nupa is unavailable."
      ],
      "value": [
        "Independent browsing remains the default.",
        "Visitors can ask questions in text or voice and get portfolio-grounded answers.",
        "Guided presentations adapt to interests without hiding the rest of the site.",
        "Contact and booking stay explicit and auditable.",
        "Nupa can be disabled or gated without breaking the portfolio.",
        "Usage is bounded by budgets, rate limits and concurrency controls.",
        "The portfolio remains usable when Nupa is unavailable."
      ],
      "contribution": {
        "lead": "I designed and built Nupa end-to-end: the assistant, its portfolio knowledge and retrieval, the tools and presentation layer, the Cloudflare Worker, and the first-party contact and booking boundary.",
        "blocks": [
          {
            "label": "Problem",
            "text": "The portfolio needed to be useful without an assistant, while still offering a more personal guided experience for visitors who wanted one."
          },
          {
            "label": "What I did",
            "text": "Built Nupa as the assistant layer: text and voice conversation, portfolio knowledge retrieval, the action and presentation system, and the first-party contact and booking workflows. Added runtime controls for flags, budgets, rate limits, consent and confirmation."
          },
          {
            "label": "Scope",
            "text": "Nupa runs on Cloudflare Workers with D1, Gemini text and Live, Google Workspace and Resend integrations. Voice and external actions depend on runtime configuration and authorization."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "Nupa / Visitor experience",
      "title": "How Nupa works",
      "intro": "The portfolio works independently. Nupa adds a text or voice guide that answers from verified portfolio knowledge, can present the work, and hands contact or booking to a first-party form.",
      "nodes": [
        {
          "id": "explore",
          "num": "01",
          "title": "Explore the portfolio",
          "visible": "Browse without an assistant.",
          "icon": "layers",
          "x": 60,
          "y": 180,
          "explanation": "Cards, Journey, Projects and Contact are available through independent navigation. The portfolio remains fully usable without Nupa."
        },
        {
          "id": "ask",
          "num": "02",
          "title": "Ask Nupa",
          "visible": "Use text or voice.",
          "icon": "mic",
          "x": 330,
          "y": 180,
          "explanation": "Visitors can ask a question in text or voice. Nupa receives the current view and relevant portfolio context, not the visitor’s screen, form values or credentials."
        },
        {
          "id": "ground",
          "num": "03",
          "title": "Ground the answer",
          "visible": "Use verified portfolio context.",
          "icon": "search",
          "x": 600,
          "y": 180,
          "explanation": "Nupa answers from verified portfolio knowledge, project dossiers and the current view. It uses tools to retrieve facts rather than inventing them."
        },
        {
          "id": "guide",
          "num": "04",
          "title": "Guide the visit",
          "visible": "Present or point to the relevant work.",
          "icon": "spark",
          "x": 870,
          "y": 180,
          "explanation": "For a tour or deeper question, Nupa can navigate the site, open project flows and use focused visual cues. The visitor can interrupt, browse away or stop at any time."
        },
        {
          "id": "confirm",
          "num": "05",
          "title": "Confirm an action",
          "visible": "Use the first-party form.",
          "icon": "check",
          "x": 1140,
          "y": 180,
          "explanation": "Contact and booking run through the first-party forms. Nupa can open a form and fill visible fields, but only the visitor’s explicit confirmation can submit an inquiry or booking."
        }
      ],
      "connections": [
        {
          "from": "explore",
          "to": "ask",
          "kind": "main"
        },
        {
          "from": "ask",
          "to": "ground",
          "kind": "main"
        },
        {
          "from": "ground",
          "to": "guide",
          "kind": "main"
        },
        {
          "from": "guide",
          "to": "confirm",
          "kind": "main"
        }
      ],
      "canvas": {
        "width": 1400,
        "height": 520
      },
      "labels": [
        {
          "text": "Independent browsing",
          "x": 165,
          "y": 86,
          "kind": "context"
        },
        {
          "text": "First-party confirmation",
          "x": 960,
          "y": 86,
          "kind": "outcome"
        }
      ],
      "spine": {
        "from": "explore",
        "to": "confirm",
        "label": "Consent, runtime flags and budgets bound every step",
        "labelX": 600,
        "labelY": 430
      },
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "Nupa visitor flow",
      "scopeNote": "System view · Voice, email, booking and connected actions remain gated by runtime configuration and authorization.",
      "start": "explore"
    }
  }
];

export const PROJECT_BY_ID = Object.fromEntries(PROJECTS.map(project => [project.id, project]));
