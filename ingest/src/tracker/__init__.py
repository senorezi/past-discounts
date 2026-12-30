"""Discount Tracker: finds discounts in promotional emails.

Layers, from the inside out (imports only point inward):

- domain: models and pure rules (detection, classification, text cleanup)
- application: use cases, and the ports (interfaces) they depend on
- infrastructure: Gmail and Postgres adapters that implement the ports
- bootstrap / cli: the composition root and the command line
"""
