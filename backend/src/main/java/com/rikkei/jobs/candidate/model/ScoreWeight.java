package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "score_weights")
public class ScoreWeight {

    @Id
    @Column(name = "source", nullable = false, length = 30)
    private String source;

    @Column(name = "weight", nullable = false)
    private Integer weight;

    public ScoreWeight() {}

    public ScoreWeight(String source, Integer weight) {
        this.source = source;
        this.weight = weight;
    }

    public String getSource() {
        return source;
    }

    public Integer getWeight() {
        return weight;
    }

    public void updateWeight(Integer weight) {
        this.weight = weight;
    }
}
