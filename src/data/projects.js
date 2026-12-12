// Approved public projects. Exactly five. Retired project records are archived in archive/data/.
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
    "project": "H2Ops",
    "category": "AI Solutions",
    "description": "Answers calls and texts, qualifies the request, and books, changes or cancels appointments.",
    "capabilities": [
      "Conversational AI",
      "Customer Experience",
      "Communication Automation"
    ],
    "cover": "assets/cards/call.webp",
    "coverAlt": "AI customer-call illustration with a humanoid robot interacting with digital screens.",
    "overview": {
      "whatItIs": [
        "AI Customer Communications answers calls and texts, qualifies the request, and books, changes or cancels appointments.",
        "It combines inquiry management, conversational voice and SMS workflows, scheduling and customer reactivation to reduce manual response work."
      ],
      "challenges": [
        "Missed calls and unanswered customer inquiries.",
        "Slow response times resulting in missed opportunities.",
        "Repetitive conversations consuming employee time.",
        "Limited customer service availability outside business hours.",
        "Time-consuming manual appointment management.",
        "Underutilized customer databases.",
        "Fragmented communication across multiple channels."
      ],
      "value": [
        "Faster and more consistent customer responses.",
        "Extended customer communication availability.",
        "Reduced administrative workload.",
        "Better utilization of existing customer databases.",
        "More efficient appointment management.",
        "Increased communication capacity without proportional staffing increases."
      ],
      "contribution": {
        "lead": "I led the project end-to-end, from the initial communication problem through planning, implementation, testing and release preparation.",
        "blocks": [
          {
            "label": "Problem",
            "text": "Slow or inconsistent responses were losing inquiries, while booking commitments needed to respect service duration and calendar availability."
          },
          {
            "label": "What I did",
            "text": "Defined the inquiry triage and appointment rules: how inquiries were captured, prioritized and routed, and when a voice or SMS response could offer or change a time. Built and tested the AI voice and SMS workflows, including booking, rescheduling and cancellation paths, then prepared the system for release."
          },
          {
            "label": "Scope",
            "text": "The voice, SMS and reactivation examples were separate workflows within one communication system; I owned the project from idea through release preparation."
          }
        ]
      },
      "cta": "Understand how it works"
    },
    "flow": {
      "eyebrow": "AI Customer Communications / Business process",
      "title": "How AI Customer Communications works",
      "intro": "Incoming inquiries and customer reactivation converge into a shared understanding stage, then branch into parallel voice and SMS conversations before next actions and CRM tracking.",
      "nodes": [
        {
          "id": "inquiries",
          "num": "01",
          "title": "Incoming inquiries",
          "visible": "Capture new customer interest.",
          "icon": "message",
          "x": 60,
          "y": 80,
          "explanation": "Collect incoming customer inquiries and relevant contact information, including the source of the inquiry where available. This helps businesses organize incoming demand and reduce the likelihood of overlooking potential opportunities."
        },
        {
          "id": "reactivation",
          "num": "02",
          "title": "Customer reactivation",
          "visible": "Reconnect with existing prospects.",
          "icon": "repeat",
          "x": 60,
          "y": 400,
          "explanation": "Identify previous customers and inactive prospects who may still benefit from the business’s services. Initiate relevant conversations to uncover opportunities within the existing customer database instead of relying exclusively on new customer acquisition."
        },
        {
          "id": "understand",
          "num": "03",
          "title": "Understand customer needs",
          "visible": "Qualify and prioritize inquiries.",
          "icon": "search",
          "x": 330,
          "y": 240,
          "explanation": "Evaluate the nature, intent and relevance of each inquiry. Determine what the customer needs and which communication or follow-up approach is appropriate, allowing the business to allocate attention more effectively."
        },
        {
          "id": "voice",
          "num": "04",
          "title": "AI voice agent",
          "visible": "Handle natural phone conversations.",
          "icon": "phone",
          "x": 600,
          "y": 120,
          "tone": "channel",
          "explanation": "Enable customers to interact with an AI-powered voice receptionist capable of understanding inquiries and supporting routine customer interactions, including appointment-related requests. This reduces dependence on staff availability for routine telephone conversations."
        },
        {
          "id": "sms",
          "num": "05",
          "title": "AI SMS agent",
          "visible": "Engage customers through text.",
          "icon": "message",
          "x": 600,
          "y": 380,
          "tone": "channel",
          "explanation": "Use conversational AI to interpret customer messages, provide relevant responses and continue interactions through SMS. Customers can communicate asynchronously while the business maintains a more consistent response process."
        },
        {
          "id": "next",
          "num": "06",
          "title": "Determine next action",
          "visible": "Turn conversations into decisions.",
          "icon": "filter",
          "x": 870,
          "y": 240,
          "explanation": "Identify the appropriate next step based on the customer’s request, conversation and available information. This may involve answering a question, managing an appointment, continuing the conversation or identifying a need for human assistance."
        },
        {
          "id": "appointment",
          "num": "07",
          "title": "Appointment management",
          "visible": "Book, reschedule or cancel.",
          "icon": "calendar",
          "x": 1140,
          "y": 120,
          "explanation": "Support appointment-related requests by checking calendar availability and managing bookings, rescheduling or cancellations. This reduces administrative work and helps customers complete routine scheduling tasks more conveniently."
        },
        {
          "id": "followup",
          "num": "08",
          "title": "Follow-up & human handoff",
          "visible": "Continue or escalate conversations.",
          "icon": "contact",
          "x": 1140,
          "y": 380,
          "explanation": "Identify conversations requiring additional attention and determine whether further communication or human involvement is appropriate. The objective is to prevent opportunities from being overlooked while recognizing the limits of automated communication."
        },
        {
          "id": "crm",
          "num": "09",
          "title": "CRM & communication tracking",
          "visible": "Maintain customer interaction visibility.",
          "icon": "pipeline",
          "x": 1410,
          "y": 240,
          "explanation": "Organize customer information, inquiry status, communication history and appointment activity. Give the business a clearer understanding of ongoing conversations and outstanding customer needs."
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
          "to": "appointment",
          "kind": "outcome"
        },
        {
          "from": "next",
          "to": "followup",
          "kind": "outcome"
        },
        {
          "from": "appointment",
          "to": "crm",
          "kind": "outcome"
        },
        {
          "from": "followup",
          "to": "crm",
          "kind": "outcome"
        }
      ],
      "canvas": {
        "width": 1720,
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
        },
        {
          "text": "Outcome paths",
          "x": 1245,
          "y": 104,
          "kind": "outcome"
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
      "viewportLabel": "AI Customer Communications horizontal business process flow",
      "scopeNote": "Business process view · Complementary workflows, not a single verified integration.",
      "start": "understand"
    }
  },
  {
    "id": "knowledge",
    "num": "04",
    "title": "B.R.A.I.N.",
    "subtitle": "Because Remembering Anything Is Nightmarish",
    "project": "H2Ops Brain",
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
        "B.R.A.I.N. — Because Remembering Anything Is Nightmarish — is a company knowledge assistant that answers employee questions from internal documents, SOPs and playbooks.",
        "It organizes standard operating procedures, business documentation and organizational memory into a structure the assistant can retrieve from, within document-access boundaries.",
        "The goal is to make company knowledge easier to find, apply and preserve."
      ],
      "challenges": [
        "Business knowledge scattered across multiple documents and platforms.",
        "Employees spending excessive time searching for information.",
        "Repeated questions consuming management time.",
        "Inconsistent execution of business procedures.",
        "Loss of institutional knowledge when employees leave.",
        "Time-consuming employee onboarding.",
        "Generic AI assistants lacking company-specific context."
      ],
      "value": [
        "Centralized organizational intelligence.",
        "Faster access to relevant business information.",
        "More consistent execution of company procedures.",
        "Reduced dependence on individual employees’ knowledge.",
        "More efficient employee training and onboarding.",
        "Company-specific AI assistance.",
        "Better preservation of institutional knowledge."
      ],
      "contribution": {
        "lead": "I worked across the knowledge structure and the assistant experience, from defining how guidance was organized to building onboarding, chat, playbooks and organizational memory.",
        "blocks": [
          {
            "label": "Problem",
            "text": "Knowledge was scattered across documents and platforms, slowing onboarding and making routine answers depend on whoever was available."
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
      "intro": "Organizational knowledge is captured, organized and maintained so the AI assistant can retrieve relevant context and support informed decisions. The library and retrieval prototype are complementary.",
      "nodes": [
        {
          "id": "documentation",
          "num": "01",
          "title": "Business documentation",
          "visible": "Capture how the business operates.",
          "icon": "clipboard",
          "x": 60,
          "y": 50,
          "explanation": "Collect standard operating procedures, company policies, sales playbooks and operational guidelines. Transform scattered business documentation into a structured organizational resource."
        },
        {
          "id": "memory",
          "num": "02",
          "title": "Organizational memory",
          "visible": "Preserve business knowledge and experience.",
          "icon": "book",
          "x": 60,
          "y": 300,
          "explanation": "Document important decisions, established practices, business strategies and lessons learned. Preserve valuable institutional knowledge so that it does not remain exclusively with individual employees or managers."
        },
        {
          "id": "organize",
          "num": "03",
          "title": "Organize business knowledge",
          "visible": "Create a structured knowledge library.",
          "icon": "layers",
          "x": 330,
          "y": 175,
          "tone": "focus",
          "explanation": "Organize business information into relevant categories, departments, procedures and playbooks. Establish a consistent structure that makes information easier to maintain, locate and understand."
        },
        {
          "id": "maintain",
          "num": "04",
          "title": "Maintain & update knowledge",
          "visible": "Keep organizational information relevant.",
          "icon": "repeat",
          "x": 600,
          "y": 175,
          "explanation": "Track changes to business documentation and maintain updated procedures as the organization evolves. Help distinguish established operating practices from outdated information."
        },
        {
          "id": "question",
          "num": "05",
          "title": "Employee question",
          "visible": "Ask questions in natural language.",
          "icon": "message",
          "x": 60,
          "y": 480,
          "explanation": "Allow employees to ask questions about company procedures, responsibilities, sales practices or operational requirements without manually searching through multiple documents."
        },
        {
          "id": "retrieve",
          "num": "06",
          "title": "Retrieve relevant knowledge",
          "visible": "Find the information that matters.",
          "icon": "search",
          "x": 330,
          "y": 480,
          "explanation": "Identify relevant passages within the assistant’s available knowledge sources based on the employee’s question. Retrieval-augmented generation helps provide company-specific context rather than relying exclusively on a general AI model’s knowledge."
        },
        {
          "id": "assistant",
          "num": "07",
          "title": "AI-powered business assistance",
          "visible": "Provide contextual business guidance.",
          "icon": "spark",
          "x": 600,
          "y": 480,
          "tone": "focus",
          "explanation": "Generate responses grounded in retrieved organizational information, within the appropriate organizational access boundaries. Help employees understand procedures, locate relevant guidance and navigate business processes."
        },
        {
          "id": "decisions",
          "num": "08",
          "title": "Informed decisions & execution",
          "visible": "Turn knowledge into practical action.",
          "icon": "check",
          "x": 870,
          "y": 480,
          "explanation": "Help employees make better-informed decisions, follow established procedures and complete routine tasks with greater independence. The objective is to improve organizational consistency while reducing dependence on management for routine guidance."
        }
      ],
      "connections": [
        {
          "from": "documentation",
          "to": "organize",
          "kind": "knowledge"
        },
        {
          "from": "memory",
          "to": "organize",
          "kind": "knowledge"
        },
        {
          "from": "organize",
          "to": "maintain",
          "kind": "knowledge"
        },
        {
          "from": "organize",
          "to": "retrieve",
          "kind": "conceptual",
          "path": "M435 325 V480"
        },
        {
          "from": "question",
          "to": "retrieve",
          "kind": "assistance"
        },
        {
          "from": "retrieve",
          "to": "assistant",
          "kind": "assistance"
        },
        {
          "from": "assistant",
          "to": "decisions",
          "kind": "assistance"
        }
      ],
      "canvas": {
        "width": 1140,
        "height": 720
      },
      "labels": [
        {
          "text": "Knowledge management",
          "x": 165,
          "y": 36,
          "kind": "knowledge"
        },
        {
          "text": "AI assistance",
          "x": 165,
          "y": 466,
          "kind": "assistance"
        },
        {
          "text": "Conceptual knowledge link",
          "x": 435,
          "y": 420,
          "kind": "conceptual"
        }
      ],
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "B.R.A.I.N. horizontal business knowledge flow",
      "scopeNote": "Business process view · The knowledge library and retrieval assistant are complementary; no automatic synchronization is verified.",
      "start": "organize"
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
        "It combines meeting intelligence, knowledge retrieval, real-time assistance and optional connected actions, while keeping recording and transcription on the Mac by default.",
        "The goal is to make AI a contextual part of professional work without making privacy an afterthought."
      ],
      "provenance": "Builds on the open-source Meeting Transcriber project.",
      "challenges": [
        "Valuable information lost after meetings.",
        "Excessive time spent taking notes and preparing summaries.",
        "Difficulty retrieving information from previous conversations.",
        "Frequent switching between business applications.",
        "Manual execution of post-meeting administrative tasks.",
        "Generic AI assistants lacking relevant workplace context.",
        "Privacy concerns surrounding sensitive business conversations."
      ],
      "value": [
        "Improved meeting productivity.",
        "Better retention and accessibility of business knowledge.",
        "Reduced post-meeting administrative workload.",
        "More informed professional conversations.",
        "Greater continuity between discussions and business actions.",
        "Reduced application switching.",
        "Greater control over sensitive information."
      ],
      "contribution": {
        "lead": "I worked on the knowledge and release layer of Safiy-Agent, building on the open-source Meeting Transcriber project.",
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
      "eyebrow": "Safiy-Agent / Continuous intelligence",
      "title": "How Safiy-Agent works",
      "intro": "Conversations and connected knowledge create context for the assistant, which supports real-time help and business actions. Preserved knowledge feeds continuous intelligence back into future context.",
      "nodes": [
        {
          "id": "capture",
          "num": "01",
          "title": "Capture conversations",
          "visible": "Capture workplace discussions.",
          "icon": "mic",
          "x": 60,
          "y": 50,
          "explanation": "Record and transcribe professional conversations across virtual and in-person meetings. Transform spoken information into searchable content that can be reviewed and used beyond the original conversation."
        },
        {
          "id": "knowledge",
          "num": "02",
          "title": "Connect knowledge",
          "visible": "Bring relevant information together.",
          "icon": "book",
          "x": 60,
          "y": 300,
          "explanation": "Organize documents, reference materials, previous conversations and project-specific information through Knowledge Banks and Workspaces. Give the AI assistant access to relevant professional context rather than relying exclusively on general knowledge."
        },
        {
          "id": "context",
          "num": "03",
          "title": "Understand context",
          "visible": "Identify relevant workplace information.",
          "icon": "search",
          "x": 330,
          "y": 175,
          "explanation": "Use conversation content, meeting history and available knowledge to establish context around the user’s current activity. Retrieve relevant information to support more meaningful assistance."
        },
        {
          "id": "assistant",
          "num": "04",
          "title": "Contextual AI assistant",
          "visible": "Provide intelligence around your work.",
          "icon": "spark",
          "x": 600,
          "y": 175,
          "tone": "focus",
          "explanation": "Combine available professional context with AI capabilities to help users understand information, explore ideas, answer questions and identify potential next steps. Reduce the need to repeatedly explain the same business context to an AI assistant."
        },
        {
          "id": "realtime",
          "num": "05",
          "title": "Real-time assistance",
          "visible": "Support conversations as they happen.",
          "icon": "message",
          "x": 870,
          "y": 50,
          "explanation": "Provide contextual suggestions, relevant answers, preparation guidance and potential action recommendations during professional conversations. Help users remain focused and better informed without constantly switching between applications."
        },
        {
          "id": "actions",
          "num": "06",
          "title": "Business action execution",
          "visible": "Turn discussions into business actions.",
          "icon": "check",
          "x": 870,
          "y": 300,
          "explanation": "Support actions across connected applications such as Gmail, Google Calendar, Google Docs, Sheets and Drive. Help translate meeting discussions into practical tasks, documents, email drafts and scheduled activities, subject to supported integrations and user permissions."
        },
        {
          "id": "preserve",
          "num": "07",
          "title": "Preserve workplace knowledge",
          "visible": "Retain valuable professional context.",
          "icon": "layers",
          "x": 1140,
          "y": 175,
          "explanation": "Organize meeting transcripts, conversation history and related information within accessible workspaces. Allow users to retrieve previous discussions and relevant knowledge without manually reconstructing past events."
        },
        {
          "id": "continuous",
          "num": "08",
          "title": "Continuous intelligence",
          "visible": "Carry knowledge into future work.",
          "icon": "repeat",
          "x": 1410,
          "y": 175,
          "explanation": "Make accumulated professional knowledge available to support future conversations, questions and activities. Create continuity between past discussions and present work while maintaining user control over stored information."
        }
      ],
      "connections": [
        {
          "from": "capture",
          "to": "context",
          "kind": "context"
        },
        {
          "from": "knowledge",
          "to": "context",
          "kind": "context"
        },
        {
          "from": "context",
          "to": "assistant",
          "kind": "assist"
        },
        {
          "from": "assistant",
          "to": "realtime",
          "kind": "assist"
        },
        {
          "from": "assistant",
          "to": "actions",
          "kind": "assist"
        },
        {
          "from": "realtime",
          "to": "preserve",
          "kind": "assist"
        },
        {
          "from": "actions",
          "to": "preserve",
          "kind": "assist"
        },
        {
          "from": "preserve",
          "to": "continuous",
          "kind": "assist"
        },
        {
          "from": "continuous",
          "to": "context",
          "kind": "feedback",
          "path": "M1515 325 C1515 520, 1490 560, 1390 560 H540 C470 560, 435 520, 435 325"
        }
      ],
      "canvas": {
        "width": 1720,
        "height": 680
      },
      "labels": [
        {
          "text": "Context sources",
          "x": 165,
          "y": 36,
          "kind": "context"
        },
        {
          "text": "Assistance & action",
          "x": 975,
          "y": 36,
          "kind": "assist"
        },
        {
          "text": "Contextual AI Assistant",
          "x": 705,
          "y": 154,
          "kind": "focus"
        },
        {
          "text": "Continuous context",
          "x": 900,
          "y": 548,
          "kind": "feedback"
        }
      ],
      "hint": "Scroll in any direction · Hover or focus a step",
      "viewportLabel": "Safiy-Agent continuous intelligence product flow",
      "scopeNote": "Product concept · Builds on open-source Meeting Transcriber · Local-first; optional connected services may use external processing.",
      "start": "assistant"
    }
  }
];

export const PROJECT_BY_ID = Object.fromEntries(PROJECTS.map(project => [project.id, project]));
