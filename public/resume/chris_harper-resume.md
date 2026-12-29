# Chris Harper

[chris@cloudcodetree.com](mailto:chris@cloudcodetree.com) | 512-938-9697 | Austin Metropolitan Area | [cloudcodetree.com](https://cloudcodetree.com) | [linkedin.com/in/cloudcodetree](https://linkedin.com/in/cloudcodetree/) | [github.com/cloudcodetree](https://github.com/cloudcodetree)

**Staff AI Enablement Engineer | AI Platform and Agentic Engineering | Developer Productivity | Engineering Leadership**

## Summary

Staff AI Enablement Engineer and former engineering manager with 18 years building web and cloud platforms. Leads AI enablement for Salient Systems engineering: a shared Claude Code and GitHub Copilot toolkit, AI workflows for code review and bug triage, guardrails and delivery metrics. Earlier, started the rebuild of Salient's CompleteView video web client, architected HIPAA-compliant AWS platforms for ALSAC/St. Jude, and led consulting teams for clients including Capital One, Rivian and GitKraken. Ships products independently, including an AI news site run by a scheduled Claude agent and a real-time neural amp modeling app for Android.

## Skills

- **AI Engineering:** Claude Code (plugins, skills, hooks, subagents, MCP) • GitHub Copilot • Agent orchestration • Agent evaluation • Model routing • RAG • pgvector • QLoRA • OpenAI API • Amazon Bedrock • LangChain
- **Languages & Frameworks:** TypeScript • Python • C++ • Angular • React • React Native • Next.js • Node.js
- **Platforms & Infrastructure:** AWS (Lambda, ECS, EKS, API Gateway, DynamoDB) • Cloudflare (Workers, Workers AI, Vectorize) • Supabase • PostgreSQL • MongoDB • Docker • Kubernetes • OpenShift • Helm • OpenTofu • GitHub Actions • Azure • GCP
- **Video & Performance:** WebCodecs • Web Workers • WebSockets • H.264/H.265 • Chrome DevTools profiling
- **Leadership:** Engineering management • Technical strategy • Cross-team planning • Hiring and mentoring • Agile

## Professional Experience

### Staff AI Enablement Engineer | Salient Systems
*Oct 2025 – Present*

Grew the role from fixing the legacy CompleteView video web client to rebuilding it, then to leading AI enablement.

- Started and maintain the shared AI toolkit for Claude Code and GitHub Copilot, used by all 23 engineers: ten plugins of skills, agents, hooks and rules, with CI checks and a test for every script that makes a decision
- Took 63 tickets to merged pull requests with AI workflows for bug triage and repair, code review, review-comment fixes and acceptance checks that publish end-to-end evidence with video and annotated screenshots
- Built guardrails for AI-assisted development: push and Jira transition gates, a guard that keeps customer data out of repositories, redaction of published reports, and isolation so parallel AI sessions cannot collide
- Set agent cost governance from measured multi-agent runs and cut token use per session by about two thirds
- Lead AI enablement for engineering: turned leadership goals into a program plan and five proposed projects covering AI regression testing, AI code review, delivery metrics, shared tooling and release automation
- Built a delivery dashboard across all products (DORA metrics, AI tool use, code review) from a year of ticket data, and analyzed pull request cycle time and escaped defects to propose a revised review process
- Built a proof-of-concept AI assistant over live device data and a knowledge base, with an evaluation set of real questions and a security model: field filtering before the model, read-only access under the asker's own sign-in, prompt-injection tests, audit logging and per-question usage limits
- Co-designed the assistant's cloud architecture with DevOps: an on-site connector, a cloud relay and hosted inference on Amazon Bedrock, with data filtered on site before it leaves
- Wrote the web client modernization strategy for executive leadership, then started the new Angular 22 monorepo and built its video engine (H.264, H.265, MJPEG), playback timeline, advanced search and alarm monitoring
- Ran discovery for company-wide single sign-on: two OpenID Connect spikes, 10 epics and 71 tickets
- Merged 256 pull requests across 5 repositories in 12 months and reviewed 276 from other engineers

### Cloud Architecture Consultant (Contract) | ALSAC/St. Jude Children's Research Hospital
*May 2023 – Aug 2025*

- Architected solutions for an enterprise healthcare platform handling 10M+ daily messages under HIPAA
- Designed real-time microservices on Python, AWS Lambda, ECS and API Gateway
- Hosted donation campaigns on Kubernetes (Red Hat OpenShift and EKS), and API microservices on EKS, under network policies, egress rules and scoped IAM
- Helped maintain an OpenShift project creator and deployed to it with Helm charts, so other teams started projects with safeguards in place, not from scratch
- Rolled out Infrastructure as Code across 15+ development teams, cutting environment setup from days to minutes
- Built CI/CD pipelines with integrated security scanning and reached sub-100ms API responses while cutting AWS costs 30%

### Engineering Manager & Technical Lead | Blue Sky Cloud Consulting
*Aug 2020 – Apr 2023*

- Managed full-stack consulting engagements for clients including GitKraken and Rivian
- Architected SaaS platforms with real-time messaging, workflow automation and analytics for 10,000+ active users
- Built real-time telemetry and predictive analytics for manufacturing IoT devices
- Led technical hiring and mentorship

### Senior Software Engineer & Team Lead | Cerity
*Aug 2018 – Aug 2020*

- Led a full-stack team building a new insurance platform on Angular, React, Python and serverless AWS
- Designed serverless applications supporting 50,000+ concurrent users with auto-scaling Lambda functions

### Lead Software Engineer | ThunderDork LLC
*May 2015 – Aug 2018*

- Led software development for Fortune 500 clients including Capital One, managing distributed teams
- Designed a microservices migration on Docker and AWS that let teams deploy independently
- Set testing frameworks and development standards that cut production incidents 40%

### Senior Engineering Roles | Netspend • Cinsay • Schematic
*2008 – 2015*

Built financial platforms serving millions of users, video-based shopping experiences, and award-winning interactive applications for Fortune 500 brands including Dell.

## Independent Projects

*2026 – Present, alongside full-time role, built with Claude Code*

- **cloudcodetree.com:** Built and run a Next.js site on a Cloudflare Worker where a scheduled Claude agent publishes AI news three times a day (951 articles), with hybrid keyword and semantic search, Supabase auth with row-level security, and infrastructure in OpenTofu
- **AmpHoarder ([amphoarder.com](https://amphoarder.com)):** Building a free, open-source Android guitar rig in React Native and C++ that plays Neural Amp Modeler captures live at 7.08 ms round-trip latency, with 24 built-in effects and MIDI foot control, now in Google Play closed testing
- **AI Engineering Curriculum:** Published 11 hands-on tutorials on RAG, fine-tuning and Claude Code, and writing DealFinder, a 37-part AI engineering course with a companion app (237 tests) covering ReAct agents, MCP, pgvector RAG, model routing, semantic caching, QLoRA, MLOps and Kubernetes

## Education, Certifications & Awards

- **Associate of Applied Arts, Computer Animation** | The Art Institute of Dallas
- **AWS Certified Developer – Associate** • Multi-Cloud Platform Certifications (Azure, GCP)
- **Webby People's Choice Award Winner** – Digital Innovation Excellence
