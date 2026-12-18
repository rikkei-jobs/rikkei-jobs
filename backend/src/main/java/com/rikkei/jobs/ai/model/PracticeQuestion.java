package com.rikkei.jobs.ai.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

/** One generated interview question belonging to an {@link InterviewPractice}. */
@Entity
@Table(name = "practice_questions")
public class PracticeQuestion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "practice_id", nullable = false)
    private Long practiceId;

    @Column(name = "q_order", nullable = false)
    private Integer qOrder;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String question;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PracticeQuestionType type;

    @Column(columnDefinition = "TEXT")
    private String answer;

    @Column(precision = 4, scale = 2)
    private BigDecimal score;

    @Column(columnDefinition = "TEXT")
    private String feedback;

    @Column(columnDefinition = "TEXT")
    private String suggestion;

    protected PracticeQuestion() {}

    public PracticeQuestion(
            Long practiceId, Integer qOrder, String question, PracticeQuestionType type) {
        this.practiceId = practiceId;
        this.qOrder = qOrder;
        this.question = question;
        this.type = type;
    }

    /** Stores the evaluated answer, score, feedback, and suggested better answer. */
    public void applyAnswer(String answer, BigDecimal score, String feedback, String suggestion) {
        this.answer = answer;
        this.score = score;
        this.feedback = feedback;
        this.suggestion = suggestion;
    }

    public Long getId() {
        return id;
    }

    public Long getPracticeId() {
        return practiceId;
    }

    public Integer getQOrder() {
        return qOrder;
    }

    public String getQuestion() {
        return question;
    }

    public PracticeQuestionType getType() {
        return type;
    }

    public String getAnswer() {
        return answer;
    }

    public BigDecimal getScore() {
        return score;
    }

    public String getFeedback() {
        return feedback;
    }

    public String getSuggestion() {
        return suggestion;
    }
}
