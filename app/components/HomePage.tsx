'use client';

import {
  Container,
  Typography,
  Button,
  Box,
  Grid,
  Card,
  CardContent,
  Avatar,
  Chip,
  useTheme,
} from '@mui/material';
import {
  AutoAwesome as AIIcon,
  Hub as AgentIcon,
  Cloud as CloudIcon,
  Code as CodeIcon,
  Email as EmailIcon,
} from '@mui/icons-material';
import { motion } from 'framer-motion';
import Link from 'next/link';

// Kept in step with the Skills section of public/resume/chris_harper-resume.md.
const skills = [
  'Claude Code', 'GitHub Copilot', 'AI Agents', 'MCP', 'Agent Evals', 'RAG', 'pgvector', 'QLoRA',
  'TypeScript', 'Python', 'React', 'Next.js', 'React Native', 'Angular', 'Node.js',
  'AWS', 'Cloudflare Workers', 'Kubernetes', 'Docker', 'PostgreSQL', 'Supabase',
  'OpenTofu', 'GitHub Actions', 'Azure', 'GCP'
];

const services = [
  {
    icon: AIIcon,
    title: 'Agentic Engineering',
    description: 'Building with Claude Code and GitHub Copilot: skills, subagents, hooks, MCP servers and context engineering. This site’s AI News runs on a scheduled Claude agent that researches and publishes three times a day.',
  },
  {
    icon: CodeIcon,
    title: 'Developer Tooling for Teams',
    description: 'Shared AI toolkits a whole team installs: plugins of skills, agents, hooks and rules, checked in CI. Guardrails for AI-assisted work, agent cost governance and delivery metrics, backed by years of leading and mentoring engineering teams.',
  },
  {
    icon: AgentIcon,
    title: 'Custom Models & Agents',
    description: 'Hands-on with the model stack: RAG, vector search, agent evaluation, model routing, fine-tuning and self-hosting. Each one wired into a real developer workflow.',
  },
  {
    icon: CloudIcon,
    title: 'Cloud & Full-Stack',
    description: 'Cloud platforms on AWS and Cloudflare, with Kubernetes, infrastructure as code and CI/CD. Full-stack delivery in TypeScript and Python, from React and Next.js front ends to serverless back ends.',
  },
];

export default function HomePage() {
  const theme = useTheme();

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      {/* Hero Section */}
      <Box
        sx={{
          minHeight: '80vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          position: 'relative',
        }}
      >
        <Box>
          <Avatar
            sx={{
              width: 150,
              height: 150,
              mx: 'auto',
              mb: 4,
              background: 'linear-gradient(135deg, #749dc4, #94bce3)',
              fontSize: '4rem',
            }}
          >
            CH
          </Avatar>
          
          <Typography
            variant="h1"
            component="h1"
            sx={{ mb: 2 }}
          >
            I build software with agents, and write down what I learn.
          </Typography>
          
          <Typography
            variant="h3"
            component="h2"
            sx={{
              mb: 4,
              color: theme.palette.text.secondary,
              fontWeight: 400,
            }}
          >
            Chris Harper · Agentic engineering and developer tooling
          </Typography>

          <Typography
            variant="h6"
            sx={{
              mb: 6,
              maxWidth: '640px',
              mx: 'auto',
              lineHeight: 1.8,
              color: theme.palette.text.secondary,
            }}
          >
            I build the tooling that lets engineering teams ship with AI agents: shared skills
            and plugins, review and triage workflows, guardrails and delivery metrics. I also
            ship my own <Box component={Link} href="/projects/" sx={{ color: '#94bce3', textDecoration: 'none' }}>products</Box>,
            write hands-on <Box component={Link} href="/tutorials/" sx={{ color: '#94bce3', textDecoration: 'none' }}>tutorials</Box>,
            and publish the day&apos;s AI developments on <Box component={Link} href="/" sx={{ color: '#94bce3', textDecoration: 'none' }}>AI News</Box>.
          </Typography>

          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button
              component={Link}
              href="/"
              variant="contained"
              size="large"
              sx={{
                px: 4,
                py: 1.5,
                background: 'linear-gradient(135deg, #749dc4, #94bce3)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #2563eb, #0891b2)',
                },
              }}
            >
              Read the AI News blog
            </Button>
            <Button
              component={Link}
              href="/about/resume/"
              variant="outlined"
              size="large"
              sx={{ px: 4, py: 1.5 }}
            >
              Resume
            </Button>
            <Button
              component={Link}
              href="/about/contact/"
              variant="outlined"
              size="large"
              sx={{ px: 4, py: 1.5 }}
            >
              Get In Touch
            </Button>
          </Box>
        </Box>
      </Box>

      {/* Skills Section */}
      <Box sx={{ py: 8 }}>
        <motion.div
          initial={false}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <Typography variant="h2" component="h2" sx={{ mb: 6, textAlign: 'center' }}>
            Technologies & Skills
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'center' }}>
            {skills.map((skill, index) => (
              <motion.div
                key={skill}
                initial={false}
                whileInView={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                viewport={{ once: true }}
              >
                <Chip
                  label={skill}
                  sx={{
                    px: 2,
                    py: 1,
                    fontSize: '1rem',
                    background: 'rgba(116,157,196, 0.1)',
                    color: '#749dc4',
                    border: '1px solid rgba(116,157,196, 0.3)',
                    '&:hover': {
                      background: 'rgba(116,157,196, 0.2)',
                    },
                  }}
                />
              </motion.div>
            ))}
          </Box>
        </motion.div>
      </Box>

      {/* Services Section */}
      <Box sx={{ py: 8 }}>
        <motion.div
          initial={false}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <Typography variant="h2" component="h2" sx={{ mb: 6, textAlign: 'center' }}>
            What I Do
          </Typography>
          <Grid container spacing={4}>
            {services.map((service, index) => {
              const Icon = service.icon;
              return (
                <Grid size={{ xs: 12, md: 6 }} key={service.title}>
                  <motion.div
                    initial={false}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: index * 0.1 }}
                    viewport={{ once: true }}
                  >
                    <Card
                      className="glass"
                      sx={{
                        height: '100%',
                        '&:hover': {
                          transform: 'translateY(-5px)',
                          transition: 'transform 0.3s ease',
                        },
                      }}
                    >
                      <CardContent sx={{ p: 4 }}>
                        <Icon
                          sx={{
                            fontSize: '3rem',
                            color: '#749dc4',
                            mb: 2,
                          }}
                        />
                        <Typography variant="h5" component="h3" sx={{ mb: 2 }}>
                          {service.title}
                        </Typography>
                        <Typography
                          variant="body1"
                          sx={{ color: theme.palette.text.secondary, lineHeight: 1.8 }}
                        >
                          {service.description}
                        </Typography>
                      </CardContent>
                    </Card>
                  </motion.div>
                </Grid>
              );
            })}
          </Grid>
        </motion.div>
      </Box>

      {/* Contact CTA */}
      <Box sx={{ py: 8, textAlign: 'center' }}>
        <motion.div
          initial={false}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <Typography variant="h3" component="h2" sx={{ mb: 4 }}>
            Let’s talk shop
          </Typography>
          <Typography
            variant="h6"
            sx={{
              mb: 6,
              maxWidth: '600px',
              mx: 'auto',
              color: theme.palette.text.secondary,
            }}
          >
            Always happy to compare notes on AI-assisted development, agents, or anything cloud and full-stack.
            Reach out or grab a time to chat.
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button
              component={Link}
              href="/about/schedule/"
              variant="contained"
              size="large"
              sx={{
                px: 4,
                py: 1.5,
                background: 'linear-gradient(135deg, #749dc4, #94bce3)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #2563eb, #0891b2)',
                },
              }}
            >
              Schedule a chat
            </Button>
            <Button
              href="mailto:chris@cloudcodetree.com"
              variant="outlined"
              size="large"
              startIcon={<EmailIcon />}
              sx={{ px: 4, py: 1.5 }}
            >
              Email Me
            </Button>
          </Box>
        </motion.div>
      </Box>
    </Container>
  );
}