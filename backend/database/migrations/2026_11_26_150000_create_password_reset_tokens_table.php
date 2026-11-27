<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('password_reset_tokens')) {
            Schema::create('password_reset_tokens', function (Blueprint $table) {
                $table->string('email')->primary();
                $table->string('token');
                $table->string('code_hash')->nullable();
                $table->timestamp('created_at')->nullable();
            });
        } elseif (!Schema::hasColumn('password_reset_tokens', 'code_hash')) {
            Schema::table('password_reset_tokens', function (Blueprint $table) {
                $table->string('code_hash')->nullable()->after('token');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('password_reset_tokens');
    }
};
