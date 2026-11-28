from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from backend.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Budget(Base):
    __tablename__ = "budgets"

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String, unique=True, nullable=False, index=True)
    allocated_amount = Column(Float, nullable=False)
    remaining_amount = Column(Float, nullable=False)
    historical_avg = Column(Float, nullable=False)
    historical_std = Column(Float, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class Claim(Base):
    __tablename__ = "claims"

    id = Column(Integer, primary_key=True, index=True)
    raw_text = Column(Text, nullable=False)
    submitter_name = Column(String, nullable=False)
    submitter_role = Column(String, nullable=False)
    status = Column(String, nullable=False, index=True)
    receipt_hash = Column(String, nullable=False, index=True)
    extracted_json = Column(Text, nullable=False)
    policy_json = Column(Text, nullable=False)
    routing_json = Column(Text, nullable=False)
    final_confidence = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    transactions = relationship("LedgerTransaction", back_populates="claim")
    audit_events = relationship("AuditEvent", back_populates="claim")


class LedgerTransaction(Base):
    __tablename__ = "ledger_transactions"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=False, index=True)
    category = Column(String, nullable=False)
    amount = Column(Float, nullable=False)
    before_balance = Column(Float, nullable=False)
    after_balance = Column(Float, nullable=False)
    tx_type = Column(String, nullable=False)  # DEBIT | REVERSAL
    status = Column(String, nullable=False)   # ACTIVE | REVERSED
    actor = Column(String, nullable=False)
    note = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    claim = relationship("Claim", back_populates="transactions")


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=True, index=True)
    event_type = Column(String, nullable=False)
    actor = Column(String, nullable=False)
    details_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    claim = relationship("Claim", back_populates="audit_events")
